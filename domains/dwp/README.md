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

| Name                                                                              | Access | Description                         | Code                                                                             |
| --------------------------------------------------------------------------------- | ------ | ----------------------------------- | -------------------------------------------------------------------------------- |
| [`GET /v1/payment-data-aggregator/award-aggregator`](#get-v1awardAggregator)      | Public | Retrieve aggregated award data      | [View](./src/handlers/v1/payment-data-aggregator/award-aggregator/get.ts)        |
| [`GET /v1/payment-data-aggregator/award-details`](#get-v1awardDetails)            | Public | Retrieve detailed award data        | [View](./src/handlers/v1/payment-data-aggregator/award-details/get.ts)           |
| [`GET /v1/payment-data-aggregator/payments-query`](#get-v1paymentsQuery)          | Public | Retrieve payments history           | [View](./src/handlers/v1/payment-data-aggregator/payments-query/get.ts)          |
| [`GET /v1/payment-data-aggregator/payments-query:scenario`](#get-v1paymentsQuery) | Public | Retrieve specified payments history | [View](./src/handlers/v1/payment-data-aggregator/payments-query/scenario/get.ts) |
| [`GET /v1/payment-data-aggregator/capi-claims`](#get-v1capiClaims)                | Public | Retrieve capi claims details        | [View](./src/handlers/v1/payment-data-aggregator/capi-claims/get.ts)             |
| [`POST /v1/payment-data-aggregator/bank-validation`](#post-v1bankValidation)      | Public | Send bank validation details        | [View](./src/handlers/v1/payment-data-aggregator/bank-validation/post.ts)        |
|                                                                                   |        |                                     |                                                                                  |
| [`GET /v1/personal-data-aggregator/citizen-preference`](#get-v1awardAggregator)   | Public | Retrieve citizen preferences        | [View](./src/handlers/v1/personal-data-aggregator/citizen-preference/get.ts)     |
| [`GET /v1/personal-data-aggregator/core-bio`](#get-v1awardDetails)                | Public | Retrieve citizen basic details      | [View](./src/handlers/v1/personal-data-aggregator/core-bio/get.ts)               |
| [`GET /v1/personal-data-aggregator/nino`](#get-v1paymentsQuery)                   | Public | Retrieve nino details               | [View](./src/handlers/v1/personal-data-aggregator/nino/get.ts)                   |
| [`GET /v1/personal-data-aggregator/residency`](#get-v1capiClaims)                 | Public | Retrieve residency details          | [View](./src/handlers/v1/personal-data-aggregator/residency/get.ts)              |
| [`GET /v1/personal-data-aggregator/guid`](#get-v1guid)                            | Public | Retrieve guid                       | [View](./src/handlers/v1/personal-data-aggregator/guid/get.ts)                   |
| [`GET /v1/personal-data-aggregator/jsaps-notes`](#get-v1jsapsNotes)               | Public | Retrieve jsaps notes                | [View](./src/handlers/v1/personal-data-aggregator/jsap-notes/get.ts)             |
| [`GET /v1/personal-data-aggregator/nationality`](#get-v1nationality)              | Public | Retrieve nationality                | [View](./src/handlers/v1/personal-data-aggregator/nationality/get.ts)            |
| [`GET /v1/personal-data-aggregator/relationship`](#get-v1relationship)            | Public | Retrieve relationships              | [View](./src/handlers/v1/personal-data-aggregator/relationship/get.ts)           |
|                                                                                   |        |                                     |                                                                                  |
| [`GET /v1/reference-data/benefit-types`](#get-v1benefitTypes)                     | Public | Retrieve all benefit types          | [View](./src/handlers/v1/reference-data/benefit-types/get.ts)                    |
| [`GET /v1/reference-data/benefit-types:code`](#get-v1benefitTypesCode)            | Public | Retrieve a specified benefit type   | [View](./src/handlers/v1/reference-data/benefit-types/code/get.ts)               |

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

---

## GET `/v1/payment-data-aggregator/payments-query/:scenario`

Retrieve payments history for a specified scenario. This is a proof of concept facility, not for live deployment.

### Path Parameter

```json
{ "code": "the required payments scenario" }
```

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

## GET `/v1/personal-data-aggregator/guid`

Retrieve citizen guid.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/jsaps-notes`

Retrieve citizen jsaps notes.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/nationality`

Retrieve citizen nationality.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/personal-data-aggregator/relationship`

Retrieve citizen relationships.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/reference-data/benefit-types`

Retrieve all benefit types.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {}
}
```

## GET `/v1/reference-data/benefit-types/:code`

Retrieve a specified benefit type.

### Path Parameter

```json
{ "code": "the required benefit type code" }
```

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
