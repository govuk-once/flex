import { config } from "@flex/config/vitest";
import { configDefaults, defineConfig, mergeConfig } from "vitest/config";

export default mergeConfig(
  config,
  defineConfig({
    test: {
      exclude: [...configDefaults.exclude, "e2e/**"],
      setupFiles: ["@flex/testing/setup/sdk"],
      env: {
        encryptionKeyArn: "arn:aws:kms:eu-west-2:123456789012:key/test-key",
        // Not declared in domain.config.ts yet; set here so tests cover the KMS path
        paymentTokenSigningKey:
          "arn:aws:kms:eu-west-2:123456789012:key/test-signing-key",
        paymentTokenNonceKey:
          "arn:aws:kms:eu-west-2:123456789012:key/test-nonce-key",
        flexPrivateGatewayUrl: "https://execute-api.eu-west-2.amazonaws.com",
        flexDvlaTestUser: "test-user",
      },
    },
  }),
);
