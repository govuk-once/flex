# Third Party Encryption Key Rotation

Use this runbook to rotate the third party encryption key, which is the asymmetric KMS key that DVLA encrypts the account linking token to before sending it to Flex.

Alternatively, go to the [Runbooks](/docs/runbooks/README.md) page to find available runbooks.

## Scope

Covers the key behind `alias/<environment>/third-party-encryption-key` in development, staging and production. It is an `RSA_4096` key, created by the `flex-params` stack.

KMS does not rotate asymmetric keys automatically, so rotating this key means replacing it with a new key and retiring the old one.

Rotate the key when misuse of it is suspected, or when its rotation interval is reached. A rotation interval has not been agreed for this key at the time of writing; once agreed, it belongs in the [Secrets Rotation Policy](/docs/secrets-rotation-policy.md).

---

## How the Key Is Used

| Part               | Where                                                                             | What it does                                                                                               |
| ------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Key and alias      | `flex-params`, `src/stack.ts`                                                     | Creates the key and points the alias at it                                                                 |
| Published key list | `flex-params`, `/<environment>/flex-param/third-party-encryption/key-arns`        | Lists the key ARNs whose public keys are published                                                         |
| Public key (JWKS)  | [`scripts/uploadWellKnownJwks.ts`](/scripts/uploadWellKnownJwks.ts)               | Runs on every Flex deployment and writes the public keys to `/.well-known/jwks.json`, served by CloudFront |
| Decryption         | [`domains/udp/src/services/linkingId.ts`](/domains/udp/src/services/linkingId.ts) | Decrypts the token with the key behind the alias                                                           |

Three properties of this setup decide the order of the steps:

- The alias is resolved when Flex is deployed, so moving the alias has no effect until Flex is redeployed.
- CloudFront caches `/.well-known/jwks.json` for up to 24 hours.
- Flex decrypts with one key at a time and does not read the token's `kid`, so the old and new keys cannot be accepted side by side.

The third property means that a rotation has a cutover window. From the Flex redeployment until DVLA encrypts with the new public key, account linking fails. Keep the window short by agreeing a cutover time with DVLA. How long DVLA caches the JWKS is not known here and should be confirmed with them.

---

## Prerequisites

- Write access to `govuk-once/flex-params` and `govuk-once/flex`, and an approver for the staging and production deployment gates.
- A role assumed for the target environment via the GDS CLI, see [Environment Setup Guide](/docs/environment-setup.md#aws-configuration-using-gds-cli). Read only access covers the checks. Invalidating the CloudFront cache and retiring the old key need elevated access, see [Leaked Secret](/docs/runbooks/leaked-secret.md#getting-required-access-privilidges).
- A DVLA contact who can confirm when their side has picked up the new public key.
- Region is `eu-west-2`.

Set the stage to ensure all commands are run against the correct environment:

```bash
export STAGE=<development|staging|production>
```

---

## Rotate One Environment at a Time

The `flex-params` pipeline deploys every merge to development, staging and production in turn, and all three share the same key construct. A change that is not limited to one environment therefore rotates all three keys at once.

Limit each change to the environment being rotated, as the examples below do with `stage === Environment.STAGING`, and rotate the lower environments first.

---

## Procedure

### 1. Create the new key

Record the ARN of the current key:

```bash
aws kms describe-key \
  --key-id "alias/${STAGE}/third-party-encryption-key" \
  --query KeyMetadata.Arn --output text
```

Find the logical ID of the existing alias resource:

```bash
aws cloudformation describe-stack-resources \
  --stack-name "${STAGE}-FlexParams" \
  --query "StackResources[?ResourceType=='AWS::KMS::Alias'].[LogicalResourceId,PhysicalResourceId]" \
  --output table
```

Raise a `flex-params` pull request that adds the new key and declares the alias as its own resource, still pointing at the current key:

```ts
const thirdPartyKeyProps = {
  keySpec: KeySpec.RSA_4096,
  keyUsage: KeyUsage.ENCRYPT_DECRYPT,
  removalPolicy: cdk.RemovalPolicy.RETAIN,
};

const currentThirdPartyKey = new Key(
  this,
  "ThirdPartyEncryptionKey",
  thirdPartyKeyProps,
);

const nextThirdPartyKey =
  stage === Environment.STAGING
    ? new Key(this, "ThirdPartyEncryptionKey202612", thirdPartyKeyProps)
    : undefined;

const thirdPartyKeyAlias = new Alias(this, "ThirdPartyEncryptionKeyAlias", {
  aliasName: `${stage}/third-party-encryption-key`,
  targetKey: currentThirdPartyKey,
});
(thirdPartyKeyAlias.node.defaultChild as CfnAlias).overrideLogicalId(
  "<logical ID of the existing alias>",
);
```

Notes on this change:

- Give the new key a construct ID that has not been used before, such as one carrying the year and month.
- The alias must keep its existing logical ID. CloudFormation can then repoint it in place in step 3. An alias with a new logical ID and the same name fails to deploy, because the name is already taken.
- On later rotations the alias is already declared this way, so only the new key is added.

Before merging, run `cdk diff` against the target environment and confirm that it shows one new `AWS::KMS::Key` and does not show any change to `AWS::KMS::Alias`:

```bash
STAGE=$STAGE pnpm cdk diff
```

Merge, wait for the pipeline to reach the target environment, then record the ARN of the new key:

```bash
aws cloudformation describe-stack-resources \
  --stack-name "${STAGE}-FlexParams" \
  --query "StackResources[?ResourceType=='AWS::KMS::Key'].[LogicalResourceId,PhysicalResourceId]" \
  --output table
```

Nothing changes for users at this point.

### 2. Agree the cutover with DVLA

Agree a time at which Flex switches keys and DVLA refreshes the JWKS. Announce the cutover in `#govuk-once-flex-dev` beforehand.

### 3. Point the alias and the published key list at the new key

Raise a second `flex-params` pull request that:

- Changes the alias target to `nextThirdPartyKey ?? currentThirdPartyKey`.
- Sets `/third-party-encryption/key-arns` for the target environment to the ARN of the new key only.

The old ARN is left out of the list on purpose. Publishing both keys would let DVLA encrypt with either, and Flex can only decrypt with one.

Confirm that `cdk diff` shows the alias as modified in place (`[~] AWS::KMS::Alias`, `TargetKeyId` only), then merge and wait for the pipeline to reach the target environment.

Nothing changes for users yet: the running function still holds the old key ARN, and the published JWKS still holds the old public key.

### 4. Redeploy Flex at the agreed time

Run the Continuous Deployment workflow in `govuk-once/flex` on `main` and approve it up to the target environment, see [Deploying Flex](/docs/runbooks/deploying-staging-production.md).

The deployment moves the UDP domain's decryption key and permissions to the new key, then uploads a JWKS holding only the new public key. The cutover window starts here.

### 5. Clear the cached JWKS

Find the environment's distribution, then invalidate the JWKS path:

```bash
aws cloudfront list-distributions \
  --query "DistributionList.Items[].[Id,Aliases.Items[0],Comment]" --output table

aws cloudfront create-invalidation \
  --distribution-id <distribution-id> \
  --paths "/.well-known/jwks.json"
```

Tell the DVLA contact that the new key is published, so that they refresh it.

### 6. Verify

Confirm that the alias resolves to the new key:

```bash
aws kms describe-key \
  --key-id "alias/${STAGE}/third-party-encryption-key" \
  --query KeyMetadata.Arn --output text
```

Confirm that the published JWKS holds one key and that its `kid` matches the new key. The `kid` is the SHA-256 digest of the public key:

```bash
curl -s "https://<environment-domain>/.well-known/jwks.json" | jq -r '.keys[].kid'

aws kms get-public-key \
  --key-id "alias/${STAGE}/third-party-encryption-key" \
  --query PublicKey --output text | base64 -d | sha256sum
```

Then confirm that linking works end to end:

- Ask the DVLA contact to confirm that they are encrypting with the new key.
- Complete a DVLA account link in the environment, or have DVLA do so.
- Check the UDP domain's `create-service-identity-link` function logs for `Failed to decrypt JWE wrapper layer` since the cutover, see [Verify Environment Health](/docs/runbooks/verify-environment-health.md).

### 7. Retire the old key

Leave the old key in place until DVLA has confirmed the switch and linking has worked for a period the team is comfortable with. Up to that point, rollback is a revert.

1. Raise a `flex-params` pull request that removes the old key's construct and points the alias directly at the new key. Keep the new key's construct ID unchanged, since renaming it would replace the key. The old key stays in the account, because its removal policy is `RETAIN`.
2. Announce in the environment's critical alerting channel that the old key is about to be disabled. Disabling and scheduling deletion both raise `kms-key-change-alert`, because they happen outside a deployment.
3. Disable the old key:

   ```bash
   aws kms disable-key --key-id <old-key-arn>
   ```

4. Once a further period has passed without decryption errors, schedule its deletion:

   ```bash
   aws kms schedule-key-deletion --key-id <old-key-arn> --pending-window-in-days 30
   ```

Disabling is reversible with `aws kms enable-key`. Deletion can be cancelled with `aws kms cancel-key-deletion` until the pending window ends, and not afterwards.

---

## Rolling Back

Rollback is possible until the old key is deleted, and has the same cutover window as the rotation.

1. Re-enable the old key if it has been disabled, or cancel its deletion if that has been scheduled.
2. Revert the step 3 pull request in `flex-params`, restoring the old key's construct first if step 7 has removed it, and wait for the pipeline to reach the target environment.
3. Redeploy Flex, clear the cached JWKS and tell the DVLA contact, as in steps 4 and 5.
4. Verify as in step 6, expecting the old key.

---

## Related

- [Secrets Rotation Policy](/docs/secrets-rotation-policy.md)
- [Leaked Secret](/docs/runbooks/leaked-secret.md)
- [IAM Change Alert](/docs/runbooks/iam-change-alert.md) (covers `kms-key-change-alert`)
- [Deploying Flex](/docs/runbooks/deploying-staging-production.md)
- [Pipeline Promotion](/docs/runbooks/pipeline-promotion.md)
