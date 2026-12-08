# @flex/dwp-domain

DWP domain to interact with the DWP enpoints.

---

## Commands

Run these from the repository root:

| Command                               | Description    |
| ------------------------------------- | -------------- |
| `pnpm --filter @flex/dwp-domain lint` | Lint files     |
| `pnpm --filter @flex/dwp-domain test` | Run tests      |
| `pnpm --filter @flex/dwp-domain tsc`  | Run type check |

Alternatively, run `pnpm <command>` from within `domains/dwp/`.

---

## API

### Handlers

| Name                                                                            | Access | Description                    | Code                                                                         |
| ------------------------------------------------------------------------------- | ------ | ------------------------------ | ---------------------------------------------------------------------------- |
| [`GET /v1/payment-data-aggregator/award-aggregator`](#get-v1awardAggregator)    | Public | Retrieve aggregated award data | [View](./src/handlers/v1/payment-data-aggregator/award-aggregator/get.ts)    |
| [`GET /v1/payment-data-aggregator/award-details`](#get-v1awardDetails)          | Public | Retrieve detailed award data   | [View](./src/handlers/v1/payment-data-aggregator/award-details/get.ts)       |
| [`GET /v1/payment-data-aggregator/payments-query`](#get-v1paymentsQuery)        | Public | Retrieve payments history      | [View](./src/handlers/v1/payment-data-aggregator/payments-query/get.ts)      |
| [`GET /v1/payment-data-aggregator/capi-claims`](#get-v1capiClaims)              | Public | Retrieve capi claims details   | [View](./src/handlers/v1/payment-data-aggregator/capi-claims/get.ts)         |
|                                                                                 |        |                                |                                                                              |
| [`GET /v1/personal-data-aggregator/citizen-preference`](#get-v1awardAggregator) | Public | Retrieve citizen preferences   | [View](./src/handlers/v1/personal-data-aggregator/citizen-preference/get.ts) |
| [`GET /v1/personal-data-aggregator/core-bio`](#get-v1awardDetails)              | Public | Retrieve citizen basic details | [View](./src/handlers/v1/personal-data-aggregator/core-bio/get.ts)           |
| [`GET /v1/personal-data-aggregator/nino`](#get-v1paymentsQuery)                 | Public | Retrieve nino details          | [View](./src/handlers/v1/personal-data-aggregator/nino/get.ts)               |
| [`GET /v1/personal-data-aggregator/residency`](#get-v1capiClaims)               | Public | Retrieve residency details     | [View](./src/handlers/v1/personal-data-aggregator/residency/get.ts)          |

---

## GET `/v1/payment-data-aggregator/award-aggregator`

Retrieve aggregated award data.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

---

## GET `/v1/payment-data-aggregator/award-aggregator`

Retrieve detailed award data.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

---

## GET `/v1/payment-data-aggregator/payments-query`

Retrieve payments history.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/payment-data-aggregator/capi-claims`

Retrieve capi claims details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

---

## GET `/v1/personal-data-aggregator/citizen-preference`

Retrieve citizen preferences.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/core-bio`

Retrieve basic citizen details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/nino`

Retrieve nino details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/residency`

Retrieve citizen residency details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

---

## Related

**FLEX:**

- [@flex/testing](/libs/testing/README.md)
- [@platform/flex](/platform/infra/flex/README.md)
- [@platform/flex: Hello Domain](/platform/infra/flex/src/stack.ts)
- [Domain Development Guide](/docs/domain-development.md)
