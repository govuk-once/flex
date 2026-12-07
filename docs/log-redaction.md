# Log Redaction and Filtering

How FLEX prevents sensitive information from reaching log aggregators, following [GDS standards for logging](https://gds-way.digital.cabinet-office.gov.uk/standards/logging.html#filtering-out-sensitive-information).

---

## Overview

FLEX uses three layers of protection to ensure sensitive data is never persisted in logs:

| Layer            | Mechanism                        | What it prevents                                              |
| ---------------- | -------------------------------- | ------------------------------------------------------------- |
| **Sanitiser**    | Key and value pattern matching   | PII and secrets in log attributes at any log level            |
| **Log clamping** | `FLEX_LOG_LEVEL_CEILING` env var | DEBUG/TRACE logs with detailed data from firing in production |
| **PII toggle**   | `FLEX_LOG_PII_DEBUG` env var     | Relaxed redaction physically impossible in production         |

---

## Sanitiser

The sanitiser ([`libs/logging/src/sanitizer.ts`](/libs/logging/src/sanitizer.ts)) runs on every log entry as the logger's JSON replacer. It processes the message and all attributes recursively, including nested objects and arrays.

### Secret patterns (always redacted)

These are never bypassed, regardless of environment or toggle settings.

**By key:** `secret`, `token`, `password`, `passwd`, `authorization`, `apikey`, `api_key`, `credential`, `private_key`, `access_key`, `client_secret`, `signing`

**By value:** JWT tokens (strings starting with `eyJ...`)

**By runtime registration:** Secret values registered with `addSecretValue()` are replaced inline wherever they appear in log strings, including inside messages and error text. The SDK registers every `secret` resource a route loads before the handler runs, so domain code does not need to do anything. Service gateways register every `secret` resource each time they resolve it, so rotated values are covered. A JSON secret registers each of its string values, including any non-secret config stored in the same secret. Secrets fetched by any other means (for example platform functions that call Secrets Manager directly) must be registered by the code that loads them:

```typescript
import { addSecretValue } from "@flex/logging";

const secret = await getSecretValue(secretId);
addSecretValue(secret);
```

### PII patterns (redacted by default)

These protect personally identifiable information and comply with data protection regulations.

**By key:** `email`, `phone`, `mobile`, `forename`, `surname`, `first_name`, `last_name`, `full_name`, `date_of_birth`, `dob`, `nino`, `national_insurance`, `postcode`, `zip_code`, `sort_code`, `account_number`, `ip_address`

**By value:**

| Pattern            | Example            |
| ------------------ | ------------------ |
| Email addresses    | `user@example.com` |
| UK phone numbers   | `+447700900000`    |
| National Insurance | `AB123456C`        |
| UK postcodes       | `SW1A 1AA`         |
| IPv4 addresses     | `192.168.1.1`      |

All redacted values are replaced with `***REDACTED***`.

### Adding new patterns

To add a new redaction pattern, edit [`libs/logging/src/sanitizer.ts`](/libs/logging/src/sanitizer.ts):

1. Add key patterns to `secretKeyPatterns` (for secrets) or `piiKeyPatterns` (for PII)
2. Add value patterns to `secretValuePatterns` (for secrets) or `piiValuePatterns` (for PII)
3. Add corresponding tests in [`libs/logging/src/sanitizer.test.ts`](/libs/logging/src/sanitizer.test.ts)

The distinction matters: secret patterns are **never** bypassed, while PII patterns can be bypassed with the debug toggle in non-production environments.

### Domain-specific redaction

Domains can register additional sensitive patterns at runtime without modifying the shared library:

```typescript
import { addSensitiveKey, addSensitivePattern } from "@flex/logging";

addSensitiveKey(/passport/i); // redact by key name
addSensitivePattern(/\b[A-Z]{2}\d{7}\b/); // redact by value content
```

- `addSensitiveKey(pattern)` — redact values under matching keys
- `addSensitivePattern(pattern)` — redact values containing matching content

Both accept a `RegExp`. These follow the same rules as built-in PII patterns: bypassed by the debug toggle, always active in production.

---

## Log level clamping

The log level clamping mechanism ([`libs/logging/src/logLevel.ts`](/libs/logging/src/logLevel.ts)) restricts the effective log level between a floor and ceiling.

In production, CDK sets `FLEX_LOG_LEVEL_CEILING=INFO` on all Lambda functions. This means:

- `logger.debug(...)` and `logger.trace(...)` calls never execute
- The `logEvent: true` option in `injectLambdaContext` (which logs full Lambda events at DEBUG level) never fires
- Detailed request/response data that may contain PII is never logged

This is a **preventive** control — sensitive data is never logged in the first place, which is the GDS recommended approach of filtering sensitive information before it reaches log storage.

### How CDK enforces this

Each Lambda construct (`FlexPublicFunction`, `FlexPrivateEgressFunction`, `FlexPrivateIsolatedFunction`) injects `FLEX_ENVIRONMENT` and conditionally sets `FLEX_LOG_LEVEL_CEILING`:

```typescript
environment: {
  ...functionProps.environment,
  FLEX_ENVIRONMENT: stage,
  ...(stage === "production" && { FLEX_LOG_LEVEL_CEILING: "INFO" }),
}
```

Platform-enforced variables (`FLEX_ENVIRONMENT`, `FLEX_LOG_LEVEL_CEILING`) are spread **after** domain-provided variables, preventing domains from overriding production safeguards.

---

## PII debug toggle

For debugging in non-production environments, PII redaction can be temporarily bypassed.

### How to enable

Set `FLEX_LOG_PII_DEBUG=true` as a Lambda environment variable. This can be done via the domain config or directly in the AWS console for a specific function.

### What it does

When enabled, **PII key and value patterns are bypassed** — data like emails, phone numbers, and postcodes will appear in logs. **Secret patterns are never bypassed** — passwords, tokens, and JWTs remain redacted.

### Production safeguards

The toggle is protected by two independent mechanisms:

1. **CDK (deploy-time):** The `FLEX_LOG_PII_DEBUG` variable is not injected for production Lambda functions. It physically does not exist in the environment.
2. **Runtime guard:** Even if `FLEX_LOG_PII_DEBUG=true` were somehow set, the sanitiser checks `FLEX_ENVIRONMENT` and blocks the toggle when it equals `production`.

---

## Environment variables

| Variable                 | Set by   | Description                                           |
| ------------------------ | -------- | ----------------------------------------------------- |
| `FLEX_ENVIRONMENT`       | CDK      | Deployment environment (e.g. `production`, `staging`) |
| `FLEX_LOG_LEVEL_CEILING` | CDK      | Maximum log verbosity (`INFO` in production)          |
| `FLEX_LOG_PII_DEBUG`     | Optional | Bypass PII redaction (non-production only)            |
| `FLEX_LOG_LEVEL_FLOOR`   | CDK      | Minimum log verbosity (default: `INFO`)               |

---

## WAF request logs

The sanitiser only covers application logs. The two web ACLs (CloudFront and API Gateway) write their own request logs straight to S3, so redaction for those is configured on the WAF logging configuration itself ([`WafRequestLogging`](/platform/infra/flex/src/constructs/waf/WafRequestLogging.ts)).

Request logging is enabled in the persistent environments only (development, staging and production).

| Web ACL    | Region      | Bucket                                 |
| ---------- | ----------- | -------------------------------------- |
| CloudFront | `us-east-1` | `aws-waf-logs-flex-<stage>-cloudfront` |
| API        | `eu-west-2` | `aws-waf-logs-flex-<stage>-api`        |

### What is logged

Only requests that WAF blocked or counted are kept. Allowed requests are dropped, which keeps ordinary user traffic out of the bucket.

WAF logs never contain the request body. They do contain the client IP address, the URI path, the query string and the request headers. When a managed rule matches, the log also holds the fragment of the request that triggered the match, which can come from the body.

### What is redacted

The values of these headers are replaced before the log record is written:

| Header              | Why                                              |
| ------------------- | ------------------------------------------------ |
| `authorization`     | User access token                                |
| `cookie`            | May carry session identifiers                    |
| `x-origin-verify`   | Shared secret between CloudFront and API Gateway |
| `x-flex-e2e-bypass` | Shared secret that lets E2E tests bypass the WAF |
| `x-linking-token`   | Identity linking token                           |

The `authorization` header is also protected on the web ACLs themselves (`dataProtectionConfig`), which covers sampled requests and rule match details as well as the logs.

The URI path and query string are not redacted. FLEX does not put tokens or secrets in either, but a path can carry an identifier such as a vehicle registration. The same paths and query strings are already recorded against the client IP address in the CloudFront access logs, and without them a blocked request cannot be investigated.

A new header that carries a secret or a token must be added to `WAF_LOG_REDACTED_HEADERS` before it is first used.

### Retention

The buckets follow the other log buckets: Object Lock in governance mode with a default retention of 90 days, and a lifecycle rule that expires objects after the same period. Governance mode (not compliance mode) is deliberate, as it lets a suitably privileged administrator remove an object if something sensitive is ever logged by mistake.

---

## Related

**FLEX:**

- [@flex/logging](/libs/logging/README.md)
- [Domain Development Guide](/docs/domain-development.md)

**External:**

- [GDS Logging Standards — Filtering out sensitive information](https://gds-way.digital.cabinet-office.gov.uk/standards/logging.html#filtering-out-sensitive-information)
- [AWS Lambda Powertools Logger](https://docs.aws.amazon.com/powertools/typescript/latest/features/logger/)
