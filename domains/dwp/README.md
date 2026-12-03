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

| Name                       | Access | Description                | Code                                |
| -------------------------- | ------ | -------------------------- | ----------------------------------- |
| [`GET /hello`](#get-hello) | Public | No VPC, fastest cold start | [View](./src/handlers/hello/get.ts) |

---

## GET `/hello`

Returns a message from a public Lambda (no VPC attachment).

### Response

```json
{
  "message": "Hello world!"
}
```

---

## Related

**FLEX:**

- [@flex/testing](/libs/testing/README.md)
- [@platform/flex](/platform/infra/flex/README.md)
- [@platform/flex: Hello Domain](/platform/infra/flex/src/stack.ts)
- [Domain Development Guide](/docs/domain-development.md)
