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
  "data": [
    {
      "claimType": "income support",
      "claims": [
        {
          "claimStatus": "active",
          "startDate": "2024-01-01",
          "endDate": "2027-03-03"
        }
      ]
    }
  ]
}
```

---

## GET `/v1/payment-data-aggregator/award-details`

Retrieve detailed award data.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {
    "ame_last_issued": {
      "status": "abc",
      "statusCode": "123",
      "data": [
        {
          "status": "ISS",
          "statusCode": 1,
          "statusDescription": "Issued",
          "amountsPerBenefitCode": [
            {
              "benefitShortName": "PIP",
              "benefitName": "Personal Independence Payment",
              "amount": 999.5,
              "benefitCode": 5100
            }
          ],
          "issueDate": "2026-11-14",
          "dueDate": "2026-11-24",
          "netAmount": 3088,
          "deductionValue": 0.5,
          "benefitCodes": [5100],
          "amount": 2000,
          "translatedDueDate": "24 November 2026"
        }
      ]
    },
    "ame_upcoming": {
      "status": "abc",
      "statusCode": "123",
      "data": []
    },
    "sas_award_details": {
      "status": "abc",
      "statusCode": "123",
      "data": [
        {
          "AA": {
            "statusCode": 200,
            "status": "success",
            "data": {
              "award_name": "attendance_allowance",
              "award_start_date": "1995-01-09",
              "award_amount_breakdown": [
                {
                  "name": "care",
                  "amount": 250,
                  "rate": "high",
                  "startDate": "2018-01-01"
                }
              ]
            }
          },
          "DLA": {},
          "ESA": {},
          "PIP": {},
          "SP": {},
          "IS": {},
          "JSA": {},
          "PC": {},
          "IB": {},
          "SDA": {},
          "CA": {}
        }
      ]
    }
  }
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
  "data": [
    {
      "benefitShortName": "SP",
      "benefitName": "State Pension",
      "amount": "965.2",
      "status": "PEN",
      "dueDate": "2027-01-04",
      "translatedDueDate": "04 ionawr 2027"
    }
  ]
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
  "data": [
    {
      "benefitShortName": "SP",
      "benefitName": "State Pension",
      "amount": "965.2",
      "status": "PEN",
      "dueDate": "2027-01-04",
      "translatedDueDate": "04 ionawr 2027"
    }
  ]
}
```

## GET `/v1/payment-data-aggregator/capi-claims`

Retrieve capi claims details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": [
    {
      "claim_start_date": "4056-12-31",
      "claim_end_date": "5482-04-31",
      "entitlementStartDate": "1968-07-30",
      "periodicity": "monthly",
      "benefitType": "PIP",
      "claim_status": "GIQApGFdlGTjmxOUyQZ",
      "awards": [
        {
          "award_start_date": "7170-12-10",
          "award_end_date": "3614-10-06",
          "award_status": "active",
          "award_amount": 0,
          "is_joint_claim": true,
          "award_Type": "w6mwkcpcBZiBV5M0PTEwCzKn",
          "award_totalEntitlementAmount": 0,
          "awardComponents": [
            {
              "type": "xyz",
              "componentRate": "1",
              "componentRateType": "xyz",
              "componentAwardAmount": 0,
              "componentBenefitType": "PIP",
              "jointClaimant": {
                "id": "xyz",
                "type": "joint"
              }
            }
          ]
        }
      ]
    }
  ]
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
  "data": {
    "mobileNumbers": ["07700 900 123", "07700 900 601"],
    "landlinesNumber": ["029 2018 0321"],
    "emailAddresses": ["myemail@somemailbox.com"],
    "correspondenceIsResidential": true,
    "correspondenceAddresses": [
      "53 Alexandra Hill, Cyncoed, Cardiff, South Glamorgan, CF23 8ST"
    ],
    "languagePreferences": "EN",
    "reasonableAdjustments": ["large text"]
  }
}
```

## GET `/v1/personal-data-aggregator/core-bio`

Retrieve basic citizen details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {
    "firstName": "John",
    "middleName": "",
    "lastName": "Yossarian",
    "dob": "1958-01-30"
  }
}
```

## GET `/v1/personal-data-aggregator/nino`

Retrieve nino details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {
    "type": "Type 1",
    "identifier": "Identifier 1"
  }
}
```

## GET `/v1/personal-data-aggregator/residency`

Retrieve citizen residency details.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {
    "address_line1": "53 Alexandra Hill",
    "address_line2": "Cyncoed",
    "post_town": "Cardiff",
    "postcode": "CF23 8ST"
  }
}
```

## GET `/v1/personal-data-aggregator/guid`

Retrieve citizen guid.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": {
    "type": "guid type 1",
    "identifier": "30fcecbe-dd60-40ae-bec9-60afa953fa78"
  }
}
```

## GET `/v1/personal-data-aggregator/jsaps-notes`

Retrieve citizen jsaps notes.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": [
    {
      "createdDate": "2024-11-24",
      "note": "NWM WWNI YL NCLC"
    }
  ]
}
```

## GET `/v1/personal-data-aggregator/nationality`

Retrieve citizen nationality.

### Response

```json
{
  "statusCode": 200,
  "status": "success",
  "data": { "nationality": "United Kingdom" }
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
