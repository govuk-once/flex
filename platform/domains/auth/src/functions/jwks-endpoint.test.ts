import { getSecret } from "@aws-lambda-powertools/parameters/secrets";
import { addSecretValue } from "@flex/logging";
import { it } from "@flex/testing";
import { beforeEach, describe, expect, vi } from "vitest";

import { handler } from "./jwks-endpoint";

vi.mock("@aws-lambda-powertools/parameters/secrets");
vi.mock("@flex/logging");

describe("JWKS Endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with JWKS when secret is valid", async () => {
    vi.mocked(getSecret).mockResolvedValue({
      n: "test-n-value",
      kid: "test-kid",
    } as never);

    const result = await handler();

    expect(result).toStrictEqual({
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        keys: [
          {
            alg: "RS256",
            e: "AQAB",
            kty: "RSA",
            n: "test-n-value",
            use: "sig",
            kid: "test-kid",
          },
        ],
      }),
    });
  });

  it("returns 500 when getSecret throws", async () => {
    vi.mocked(getSecret).mockRejectedValue(new Error("Secrets Manager error"));

    const result = await handler();

    expect(result).toStrictEqual({
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal Server Error" }),
    });
  });

  it("returns 500 when secret fails schema validation", async () => {
    vi.mocked(getSecret).mockResolvedValue({ unexpected: "shape" } as never);

    const result = await handler();

    expect(result).toStrictEqual({
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal Server Error" }),
    });
  });

  describe("log redaction", () => {
    const privateMembers = {
      d: "test-d",
      p: "test-p",
      q: "test-q",
      dp: "test-dp",
      dq: "test-dq",
      qi: "test-qi",
    };

    it("registers only the private JWK members", async () => {
      vi.mocked(getSecret).mockResolvedValue({
        ...privateMembers,
        alg: "RS256",
        e: "AQAB",
        kty: "RSA",
        n: "test-n-value",
        use: "sig",
        kid: "test-kid",
      } as never);

      await handler();

      expect(addSecretValue).toHaveBeenCalledExactlyOnceWith([
        "test-d",
        "test-p",
        "test-q",
        "test-dp",
        "test-dq",
        "test-qi",
        undefined,
      ]);
    });

    it("registers private members even when the secret fails schema validation", async () => {
      vi.mocked(getSecret).mockResolvedValue(privateMembers as never);

      const result = await handler();

      expect(result).toMatchObject({ statusCode: 500 });
      expect(addSecretValue).toHaveBeenCalledExactlyOnceWith(
        expect.arrayContaining(Object.values(privateMembers)),
      );
    });

    it("does not call register when secret fails schema validation", async () => {
      vi.mocked(getSecret).mockResolvedValue("invalid shape");

      const result = await handler();

      expect(result).toMatchObject({ statusCode: 500 });
      expect(addSecretValue).not.toHaveBeenCalled();
    });
  });
});
