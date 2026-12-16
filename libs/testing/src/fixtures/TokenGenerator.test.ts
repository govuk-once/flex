import { getSecret } from "@aws-lambda-powertools/parameters/secrets";
import { getParameter } from "@aws-lambda-powertools/parameters/ssm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getTokenGenerator,
  parseTestUser,
  TestUserError,
} from "./TokenGenerator";

vi.mock("@aws-lambda-powertools/parameters/secrets");
vi.mock("@aws-lambda-powertools/parameters/ssm");

const validSecret = {
  email: "user@example.com",
  password: "example-password", // pragma: allowlist secret
  totp: "EXAMPLETOTP",
};

// Powertools types `getSecret` for string/binary, but `transform: "json"` returns objects.
const resolveSecret = (value: unknown) =>
  vi.mocked(getSecret).mockResolvedValue(value as never);

describe("parseTestUser", () => {
  it.each([undefined, ""])("defaults to e2e for %j", (value) => {
    expect(parseTestUser(value)).toBe("e2e");
  });

  it.each(["e2e", "local"])("accepts %s", (value) => {
    expect(parseTestUser(value)).toBe(value);
  });

  it.each(["nope", "toString", "E2E"])("rejects %s", (value) => {
    expect(() => parseTestUser(value)).toThrow(
      new TestUserError(
        `Unknown test user "${value}". Expected one of: e2e, local`,
      ),
    );
  });
});

describe("getTokenGenerator", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resolveSecret(validSecret);
    vi.mocked(getParameter).mockResolvedValue("param");
  });

  it("loads the e2e user by default", async () => {
    await getTokenGenerator("staging");

    expect(getSecret).toHaveBeenCalledWith(
      "/staging/flex-secret/e2e/test_user",
      { transform: "json" },
    );
  });

  it("loads the local user when asked", async () => {
    await getTokenGenerator("staging", "local");

    expect(getSecret).toHaveBeenCalledWith(
      "/staging/flex-secret/local/test_user",
      { transform: "json" },
    );
  });

  it("explains when the secret does not exist", async () => {
    const notFound = Object.assign(new Error("not found"), {
      name: "ResourceNotFoundException",
    });
    vi.mocked(getSecret).mockRejectedValue(notFound);

    await expect(getTokenGenerator("staging", "local")).rejects.toThrow(
      new TestUserError(
        "Secret not found: /staging/flex-secret/local/test_user",
      ),
    );
  });

  it.each([undefined, { email: "not-an-email" }])(
    "explains when the secret is empty or the wrong shape (%j)",
    async (value) => {
      resolveSecret(value);

      await expect(getTokenGenerator("staging", "local")).rejects.toThrow(
        new TestUserError(
          "Secret /staging/flex-secret/local/test_user is empty or not in the expected shape (email, password, totp)",
        ),
      );
    },
  );

  it("does not hide other errors", async () => {
    vi.mocked(getSecret).mockRejectedValue(new Error("AccessDenied"));

    await expect(getTokenGenerator("staging", "local")).rejects.toThrow(
      "AccessDenied",
    );
  });
});
