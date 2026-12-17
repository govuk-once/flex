# @flex/dvla-domain

Exposes DVLA driving licence, vehicle and share code data to the app. Handlers never call the remote DVLA API directly; every request goes through the [DVLA service gateway](/platform/domains/dvla/README.md), which owns the DVLA credentials. Responses are validated against the gateway's schemas, re-exported in [`src/schemas`](./src/schemas/index.ts).

---

## Commands

Run these from the repository root:

| Command                                    | Description       |
| ------------------------------------------ | ----------------- |
| `pnpm --filter @flex/dvla-domain lint`     | Lint files        |
| `pnpm --filter @flex/dvla-domain test`     | Run tests         |
| `pnpm --filter @flex/dvla-domain test:e2e` | Run the e2e tests |
| `pnpm --filter @flex/dvla-domain tsc`      | Run type check    |

Alternatively, run `pnpm <command>` from within `domains/dvla/`.

---

## API

### Handlers

| Name                                                             | Access  | Description                                   | Code                                                     |
| ---------------------------------------------------------------- | ------- | --------------------------------------------- | -------------------------------------------------------- |
| [`GET /v1/customer/licence`](#get-v1customerlicence)             | Public  | Get the user's driving licence                | [View](./src/handlers/v1/customer/licence/get.ts)        |
| [`GET /v1/customer/vehicles`](#get-v1customervehicles)           | Public  | List the user's vehicles                      | [View](./src/handlers/v1/customer/vehicles/get.ts)       |
| [`GET /v1/customer/vehicle/:id`](#get-v1customervehicleid)       | Public  | Get one of the user's vehicles                | [View](./src/handlers/v1/customer/vehicle/[id]/get.ts)   |
| [`GET /v1/customer/payment-token`](#get-v1customerpayment-token) | Public  | Create a token for the DVLA payment flow      | [View](./src/handlers/v1/customer/payment-token/get.ts)  |
| [`GET /v1/vehicle-enquiry/:reg`](#get-v1vehicle-enquiryreg)      | Public  | Look up a vehicle by registration number      | [View](./src/handlers/v1/vehicle-enquiry/[reg]/get.ts)   |
| [`POST /v1/share-code`](#post-v1share-code)                      | Public  | Create a driving licence share code           | [View](./src/handlers/v1/share-code/post.ts)             |
| [`POST /v1/share-code/:id/cancel`](#post-v1share-codeidcancel)   | Public  | Cancel a share code                           | [View](./src/handlers/v1/share-code/[id]/cancel/post.ts) |
| [`POST /v1/test-notification`](#post-v1test-notification)        | Public  | Ask DVLA to send the user a test notification | [View](./src/handlers/v1/test-notification/post.ts)      |
| [`POST /v1/unlink`](#post-v1unlink-private)                      | Private | Unlink a user's DVLA account                  | [View](./src/handlers/v1/unlink/post.private.ts)         |

### Request flow

Every handler except `GET /v1/vehicle-enquiry/:reg` works on behalf of a user, and does the following:

1. Looks up the user's DVLA linking ID from the UDP domain (`GET /v1/identity/dvla`).
2. Gets a DVLA session token from the gateway (`GET /v1/authenticate`).
3. Calls the matching gateway route with the token and linking ID.

Public routes take the user from the authenticated request. The private unlink route takes it from the `User-Id` header.

### Errors

Implemented in [`src/services/errors.ts`](./src/services/errors.ts).

| Status | When                                                                                     |
| ------ | ---------------------------------------------------------------------------------------- |
| `400`  | DVLA rejected the request                                                                |
| `404`  | The user has no DVLA linking ID, or DVLA returned a mapped `404` code (see below)        |
| `429`  | DVLA rate-limited the request                                                            |
| `502`  | Authentication with DVLA failed, the UDP lookup failed, or DVLA returned any other error |

Mapped DVLA `404` codes are returned with a body of the form:

```json
{
  "code": "GUK-404-01",
  "message": "Linking ID held is no longer valid"
}
```

`GUK-404-01` is mapped for every route that handles mapped codes. Individual routes may map extra codes, listed in their sections below. `GET /v1/vehicle-enquiry/:reg` and `POST /v1/unlink` do not map any codes.

---

## GET `/v1/customer/licence`

Returns the authenticated user's driving licence.

**Response:** `200 OK` with [`DriversLicenceSchema`](./src/schemas/licence.ts).

**Extra `404` codes:**

| Code         | Message                                      |
| ------------ | -------------------------------------------- |
| `GUK-404-02` | Customer not found                           |
| `GUK-404-04` | Driving Licence not found                    |
| `GUK-404-05` | Resource not found                           |
| `GUK-404-06` | Driving licence not found in Drivers service |

---

## GET `/v1/customer/vehicles`

Returns the vehicles linked to the authenticated user.

**Response:** `200 OK` with [`CustomerVehiclesSchema`](./src/schemas/vehicle.ts).

---

## GET `/v1/customer/vehicle/:id`

Returns a single vehicle linked to the authenticated user.

**Path parameters:** `id`, the DVLA vehicle ID.

**Response:** `200 OK` with [`CustomerVehicleSchema`](./src/schemas/vehicle.ts).

---

## GET `/v1/customer/payment-token`

Creates a short-lived token the app sends to the DVLA payment flow, so the vehicle's details never travel in plain text or in a reusable link. Implemented in [`src/services/payment-token.ts`](./src/services/payment-token.ts).

**Query parameters:** `registrationNumber`, the vehicle's registration (see [`PaymentTokenQuerySchema`](./src/schemas/payment-token.ts)). The route looks it up in the user's vehicle list (`GET /v1/customer/vehicles` on the gateway), ignoring spaces and case. A registration that isn't on the user's account returns `404`. A missing or malformed registration, or any other query parameter, returns `400`. The registration is recorded in CloudFront access logs.

**Response:** `200 OK` with [`PaymentTokenSchema`](./src/schemas/payment-token.ts).

The lookup uses the user's linking ID, which proves the user owns the vehicle, and the registration in the token always comes from DVLA's record rather than from the request. The route then:

1. Builds the claims: `linking_id`, `vrm`, `iat`, `exp` (120 seconds), `jti` and `nonce`.
2. Signs them as an `ES256` (P-256) JWT with the payment token signing key.
3. Encrypts the JWT as an `ECDH-ES+A256KW` / `A256GCM` JWE, using the first P-256 `use: "enc"` key in DVLA's JWKS. RSA keys in the JWKS are ignored, so the route uses no RSA keys at all.

The `nonce` is an HMAC (from the payment token nonce key) of the linking ID, vehicle ID and DVLA's `taxedUntil` date. It's the same for every request about one vehicle until its tax changes, so DVLA can spot a repeat payment attempt. It's deliberately simple until DVLA confirm what they need: for a vehicle with no `taxedUntil` (untaxed or SORN) it repeats every time the vehicle is paid for.

KMS failures return `500`. A JWKS that can't be fetched, or has no encryption key, returns `502`.

**Keys.** The route uses KMS keys when the `paymentTokenSigningKey` and `paymentTokenNonceKey` ARNs are set. Those keys don't exist yet, and the platform only grants `kms:Decrypt`, so they aren't declared in `domain.config.ts`. Until they are:

- **Personal and PR stages** use dev keys derived from a seed ([`payment-token-dev-keys.ts`](./src/services/payment-token-dev-keys.ts)). If DVLA's JWKS can't be fetched or has no encryption key, the token is encrypted to a dev key (`kid: flex-dev-encryption`) instead of returning `502`. The seed isn't secret, so these tokens protect nothing.
- **Persistent environments** (`development`, `staging` and `production`) never use dev keys, and nor does a Lambda with no `FLEX_ENVIRONMENT`. Without the KMS keys the route returns `500`.

**Feature flag.** The route is behind `paymentTokenEnabled`, which is on in `development` (personal and PR stages count as `development` for flags) and off in staging and production. While it's off, the route returns `404` before calling UDP, DVLA or KMS. Setting a `paymentTokenEnabled` environment variable to `true` or `false` on the Lambda overrides it. In practice the route only produces tokens on personal and PR stages until the KMS keys exist: `development` has the flag on but returns `500` without them.

To read a token from your stage, run `pnpm payment-token:decrypt <token>` from the repository root. See [`.env.payment-token.example`](/.env.payment-token.example).

---

## GET `/v1/vehicle-enquiry/:reg`

Looks up a vehicle by registration number. It does not use the user's linking ID.

**Path parameters:** `reg`, the vehicle registration number.

**Response:** `200 OK` with [`VehicleSchema`](./src/schemas/vehicle.ts).

---

## POST `/v1/share-code`

Creates a share code for the authenticated user's driving licence. No request body is needed.

**Response:** `200 OK` with [`ShareCodeWithoutIdSchema`](./src/schemas/share-code.ts).

---

## POST `/v1/share-code/:id/cancel`

Cancels one of the authenticated user's share codes. No request body is needed.

**Path parameters:** `id`, the share code ID.

**Response:** `200 OK` with [`ShareCodeWithoutIdSchema`](./src/schemas/share-code.ts).

---

## POST `/v1/test-notification`

Asks DVLA to send a test notification to the authenticated user. No request body is needed.

**Response:** `202 Accepted` with no body.

---

## POST `/v1/unlink` (private)

Unlinks a user's DVLA account. This route is only available on the private gateway, for platform callers.

**Headers:**

| Header    | Required | Description                |
| --------- | -------- | -------------------------- |
| `User-Id` | Yes      | The FLEX user ID to unlink |

**Response:** `200 OK` with the gateway's response body.

---

## Related

**FLEX:**

- [@flex/dvla-service-gateway](/platform/domains/dvla/README.md)
- [@flex/udp-domain](/domains/udp/README.md)
- [@flex/sdk](/libs/sdk/README.md)
- [@flex/testing](/libs/testing/README.md)
- [Domain Development Guide](/docs/domain-development.md)
