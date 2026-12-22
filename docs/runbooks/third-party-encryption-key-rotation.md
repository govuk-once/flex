# Third Party Encryption Key Rotation

Use this runbook to rotate the third party encryption key, which is the asymmetric KMS key that DVLA encrypts the account linking token to before sending it to Flex.

Alternatively, go to the [Runbooks](/docs/runbooks/README.md) page to find available runbooks.

## Scope

Covers the third party encryption keys in development, staging and production. Each is an `RSA_4096` key, created by the `flex-params` stack.

KMS does not rotate asymmetric keys automatically, so rotating this key means adding a new key, moving DVLA onto it and retiring the old one. Flex accepts both keys in the meantime, so account linking keeps working throughout.

Rotate the key when its rotation interval is reached, or when misuse of it is suspected. A rotation interval has not been agreed for this key at the time of writing; once agreed, it belongs in the [Secrets Rotation Policy](/docs/secrets-rotation-policy.md).

When misuse is suspected, follow [Leaked Secret](/docs/runbooks/leaked-secret.md) for the incident process and run the steps below without the waiting periods.

---

## How the Key Is Used

One SSM parameter, `/<environment>/flex-param/third-party-encryption/key-arns`, lists the ARNs of the keys in use, comma separated and without spaces. Its value is set in `flex-params`, and two parts of Flex read it:

| Part        | Where                                                                             | What it does with the list                                                            |
| ----------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Public keys | [`scripts/uploadWellKnownJwks.ts`](/scripts/uploadWellKnownJwks.ts)               | Publishes the public key of every listed key at `/.well-known/jwks.json`              |
| Decryption  | [`domains/udp/src/services/linkingId.ts`](/domains/udp/src/services/linkingId.ts) | Tries each listed key in order until one decrypts the token, as a `kms:list` resource |

Two properties of this setup matter during a rotation:

- Both parts read the list when Flex is deployed, so a change to the list has no effect until Flex is redeployed.
- CloudFront caches `/.well-known/jwks.json` for up to 24 hours.

Flex does not read `alias/<environment>/third-party-encryption-key`, so the alias plays no part in a rotation.

---

## Prerequisites

- Write access to `govuk-once/flex-params` and `govuk-once/flex`, and an approver for the staging and production deployment gates.
- A role assumed for the target environment via the GDS CLI, see [Environment Setup Guide](/docs/environment-setup.md#aws-configuration-using-gds-cli). Read only access covers the checks. Invalidating the CloudFront cache and retiring the old key need elevated access, see [Leaked Secret](/docs/runbooks/leaked-secret.md#getting-required-access-privilidges).
- A DVLA contact who can confirm when their side is encrypting with the new key.
- Region is `eu-west-2`.

Set the stage to ensure all commands are run against the correct environment:

```bash
export STAGE=<development|staging|production>
```

---

## Rotate One Environment at a Time

The `flex-params` pipeline deploys every merge to development, staging and production in turn, and all three share the same key constructs. A new key that is not limited to one environment is therefore created in all three.

Limit each change to the environment being rotated, as the example below does with `stage === Environment.STAGING`, and rotate the lower environments first.

---

## Procedure

### 1. Create the new key

Raise a `flex-params` pull request that adds a key next to the existing one in `src/stack.ts`:

```ts
if (stage === Environment.STAGING) {
  new Key(this, "ThirdPartyEncryptionKey202612", {
    alias: `${stage}/third-party-encryption-key-202612`,
    keySpec: KeySpec.RSA_4096,
    keyUsage: KeyUsage.ENCRYPT_DECRYPT,
    removalPolicy: cdk.RemovalPolicy.RETAIN,
  });
}
```

Give the key a construct ID and an alias that have not been used before, such as ones carrying the year and month.

Before merging, run `cdk diff` against the target environment and confirm that it only adds one `AWS::KMS::Key` and one `AWS::KMS::Alias`:

```bash
STAGE=$STAGE pnpm cdk diff
```

Merge, wait for the pipeline to reach the target environment, then record the ARN of the new key:

```bash
aws kms describe-key \
  --key-id "alias/${STAGE}/third-party-encryption-key-202612" \
  --query KeyMetadata.Arn --output text
```

### 2. Add the new key to the list

Raise a second `flex-params` pull request that appends the new ARN to `/third-party-encryption/key-arns` for the target environment, after the old one:

```ts
"/third-party-encryption/key-arns":
  "<old-key-arn>,<new-key-arn>",
```

Do not put a space after the comma: the list is also used as an IAM resource list, and a space makes the ARN invalid.

Merge and wait for the pipeline to reach the target environment.

### 3. Redeploy Flex

Run the Continuous Deployment workflow in `govuk-once/flex` on `main` and approve it up to the target environment, see [Deploying Flex](/docs/runbooks/deploying-staging-production.md).

From this deployment, Flex accepts tokens encrypted to either key and publishes both public keys.

The published JWKS may be up to 24 hours stale at the edge. To publish the new key immediately, find the environment's distribution and invalidate the path:

```bash
aws cloudfront list-distributions \
  --query "DistributionList.Items[].[Id,Aliases.Items[0],Comment]" --output table

aws cloudfront create-invalidation \
  --distribution-id <distribution-id> \
  --paths "/.well-known/jwks.json"
```

### 4. Verify that both keys are published

The published JWKS should hold two keys:

```bash
curl -s "https://<environment-domain>/.well-known/jwks.json" | jq -r '.keys[].kid'
```

A `kid` is the SHA-256 digest of the public key, so the new key's `kid` can be worked out and matched against that output:

```bash
aws kms get-public-key \
  --key-id <new-key-arn> \
  --query PublicKey --output text | base64 -d | sha256sum
```

### 5. Move DVLA onto the new key

Give the DVLA contact the new key's `kid`, and ask them to encrypt with that key and to confirm once they have switched. Which key DVLA picks when two are published is not known here; Flex accepts either, so their timing does not matter.

Once they have confirmed:

- Complete a DVLA account link in the environment, or have DVLA do so.
- Check the UDP domain's `create-service-identity-link` function logs for `Failed to decrypt JWE wrapper layer` since the switch, see [Verify Environment Health](/docs/runbooks/verify-environment-health.md).
- Confirm that the old key has stopped decrypting tokens. Flex still tries it first, so failed calls are expected and successful ones are not:

  ```bash
  aws cloudtrail lookup-events \
    --lookup-attributes AttributeKey=ResourceName,AttributeValue=<old-key-arn> \
    --start-time <time-of-switch> \
    --query "Events[?EventName=='Decrypt'].CloudTrailEvent" --output text \
    | jq -r '.errorCode // "success"' | sort | uniq -c
  ```

### 6. Remove the old key from the list

Leave both keys listed until DVLA has confirmed the switch and the old key has not decrypted a token for a period the team is comfortable with. Until this step, nothing needs rolling back.

Raise a `flex-params` pull request that sets `/third-party-encryption/key-arns` for the target environment to the new ARN only. Merge it, wait for the pipeline, then redeploy Flex as in step 3.

Flex now accepts and publishes the new key only.

### 7. Retire the old key

1. Announce in the environment's critical alerting channel that the old key is about to be disabled. Disabling and scheduling deletion both raise `kms-key-change-alert`, because they happen outside a deployment.
2. Disable the old key:

   ```bash
   aws kms disable-key --key-id <old-key-arn>
   ```

3. Once a further period has passed without decryption errors, raise a `flex-params` pull request that removes the old key's construct for the target environment. The key itself stays in the account, because its removal policy is `RETAIN`; its alias is deleted.
4. Schedule the key's deletion:

   ```bash
   aws kms schedule-key-deletion --key-id <old-key-arn> --pending-window-in-days 30
   ```

Disabling is reversible with `aws kms enable-key`. Deletion can be cancelled with `aws kms cancel-key-deletion` until the pending window ends, and not afterwards.

---

## Rolling Back

| Reached                           | To go back                                                                                                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Steps 1 to 5                      | Nothing is broken, since the old key is still accepted. To abandon the rotation, ask DVLA to return to the old key, then remove the new ARN from the list and redeploy Flex |
| Step 6                            | Put the old ARN back in the list and redeploy Flex                                                                                                                          |
| Step 7, before the key is deleted | Enable the old key, or cancel its deletion, then put its ARN back in the list and redeploy Flex                                                                             |

Once the old key has been deleted, tokens encrypted to it cannot be decrypted, and the only way back is another rotation.

---

## Related

- [Secrets Rotation Policy](/docs/secrets-rotation-policy.md)
- [Leaked Secret](/docs/runbooks/leaked-secret.md)
- [IAM Change Alert](/docs/runbooks/iam-change-alert.md) (covers `kms-key-change-alert`)
- [Deploying Flex](/docs/runbooks/deploying-staging-production.md)
- [Pipeline Promotion](/docs/runbooks/pipeline-promotion.md)
- [`@flex/sdk` resource types](/libs/sdk/README.md)
