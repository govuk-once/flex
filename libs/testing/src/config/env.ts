import { sanitiseStageName, Url } from "@flex/utils";
import { z } from "zod";

export const e2eEnvSchema = z.object({
  FLEX_API_URL: Url.describe("Base URL of the deployed API"),
  FLEX_PRIVATE_GATEWAY_URL: Url.describe(
    "Base URL of the deployed private gateway",
  ),
  JWT: z.object({
    VALID: z.string(),
    INVALID: z.string(),
    UNKNOWN_USER: z
      .string()
      .optional()
      .describe(
        "Valid token for a user that has never been registered in UDP. Only available for stubbed auth (not staging/production)",
      ),
  }),
  E2E_BYPASS_TOKEN: z
    .string()
    .describe(
      "Secret token for the x-flex-e2e-bypass WAF header to skip IP reputation blocking",
    ),
  STAGE: z
    .string()
    .optional()
    .transform(
      (v) =>
        sanitiseStageName(v ?? process.env.STAGE ?? process.env.USER) ??
        "development",
    )
    .describe(
      "Environment name (<username>, pr-<number>, development, staging, production)",
    ),
  ENVIRONMENT: z
    .string()
    .optional()
    .transform((v) => {
      const stage =
        sanitiseStageName(v ?? process.env.STAGE ?? process.env.USER) ??
        "development";
      const allowed = ["development", "staging", "production"];

      return allowed.includes(stage) ? stage : "development";
    })
    .describe(
      "Strict environment tier for SSM (development, staging, or production)",
    ),
});

export type E2EEnv = z.output<typeof e2eEnvSchema>;
