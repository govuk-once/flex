import { config } from "@flex/config/vitest";
import { configDefaults, defineConfig, mergeConfig } from "vitest/config";

export default mergeConfig(
  config,
  defineConfig({
    test: {
      exclude: [...configDefaults.exclude, "e2e/**"],
      setupFiles: ["@flex/testing/setup/sdk"],
      env: {
        encryptionKey: "arn:aws:kms:eu-west-2:123456789012:key/test-key",
        thirdPartyEncryptionKeyArns:
          "arn:aws:kms:eu-west-2:123456789012:key/first-key,arn:aws:kms:eu-west-2:123456789012:key/second-key",
        privateGatewayUrl: "https://execute-api.eu-west-2.amazonaws.com",
        udpNotificationSecret: "test-notification-secret", // pragma: allowlist secret
        sessionHashKey: "test-key",
        dvlaJwtIssuer:
          "https://customer-account-external-ui-ext.dvla.gov.uk/govuk-app",
        environment: "development",
      },
    },
  }),
);
