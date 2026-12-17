import * as nodeCrypto from "node:crypto";

import { type HttpFixture, it, token } from "@flex/testing";
import {
  deriveDevPaymentTokenKeys,
  DEV_ENCRYPTION_KID,
  DEV_SIGNING_KID,
  readDevPaymentToken,
} from "@services/payment-token-dev-keys";
import {
  linkingId,
  serviceIdentityLink,
  session,
  userId,
} from "@tests/fixtures";
import * as jose from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, vi } from "vitest";

import { handler } from "./get";

const NONCE_SECRET = "test-nonce-secret"; // pragma: allowlist secret
const ENCRYPTION_KID = "dvla-enc-2026-12";

const { mockKmsSend } = vi.hoisted(() => ({ mockKmsSend: vi.fn() }));

vi.mock("@aws-sdk/client-kms", () => ({
  KMSClient: class {
    send = mockKmsSend;
  },
  SignCommand: class {
    readonly command = "Sign";
    constructor(
      public input: { Message: Uint8Array; SigningAlgorithm: string },
    ) {}
  },
  GenerateMacCommand: class {
    readonly command = "GenerateMac";
    constructor(public input: { Message: Uint8Array }) {}
  },
}));

interface MockCommand {
  command: "Sign" | "GenerateMac";
  input: { Message: Uint8Array; SigningAlgorithm?: string };
}

let signingPrivateKey: nodeCrypto.KeyObject;
let signingPublicKey: nodeCrypto.KeyObject;
let encryptionPrivateKey: nodeCrypto.KeyObject;
let jwks: { keys: jose.JWK[] };

beforeAll(async () => {
  const signingKeys = nodeCrypto.generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  signingPrivateKey = signingKeys.privateKey;
  signingPublicKey = signingKeys.publicKey;

  const encryptionKeys = nodeCrypto.generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  encryptionPrivateKey = encryptionKeys.privateKey;

  // DVLA's own RSA keys, which must be ignored for encryption
  const { publicKey: dvlaRsaPublicKey } = nodeCrypto.generateKeyPairSync(
    "rsa",
    { modulusLength: 2048 },
  );

  jwks = {
    keys: [
      {
        ...(await jose.exportJWK(dvlaRsaPublicKey)),
        use: "sig",
        alg: "PS256",
        kid: "dvla-sig",
      },
      {
        ...(await jose.exportJWK(dvlaRsaPublicKey)),
        use: "enc",
        alg: "RSA-OAEP-256",
        kid: "dvla-rsa-enc",
      },
      {
        ...(await jose.exportJWK(encryptionKeys.publicKey)),
        use: "enc",
        alg: "ECDH-ES+A256KW",
        kid: ENCRYPTION_KID,
      },
    ],
  };
});

beforeEach(() => {
  // Stand in for KMS with real keys so the token can be decrypted and verified
  mockKmsSend.mockImplementation(({ command, input }: MockCommand) => {
    if (command === "Sign") {
      expect(input.SigningAlgorithm).toBe("ECDSA_SHA_256");

      // Like KMS, Node returns ECDSA signatures DER-encoded
      return {
        Signature: nodeCrypto.sign("sha256", input.Message, signingPrivateKey),
      };
    }

    return {
      Mac: nodeCrypto
        .createHmac("sha256", NONCE_SECRET)
        .update(input.Message)
        .digest(),
    };
  });
});

const createVehicle = (overrides = {}) => ({
  vehicleId: 12345,
  registrationNumber: "AA11ABC",
  make: "FORD",
  motStatus: "Valid",
  taxStatus: "Taxed",
  taxedUntil: "2027-01-01",
  ...overrides,
});

/** The user's vehicle list, containing one vehicle by default */
const createCustomerVehicles = (overrides = {}) => ({
  customerVehicles: [createVehicle(overrides)],
});

async function readToken({ body }: { body: string }) {
  const { token: jwe, expiresAt } = JSON.parse(body) as {
    token: string;
    expiresAt: string;
  };

  const { plaintext, protectedHeader } = await jose.compactDecrypt(
    jwe,
    encryptionPrivateKey,
  );

  const { payload, protectedHeader: jwsHeader } = await jose.jwtVerify(
    new TextDecoder().decode(plaintext),
    signingPublicKey,
    { issuer: "urn:gds:flex:dvla-payment-token", audience: "dvla-payments" },
  );

  return { expiresAt, jweHeader: protectedHeader, jwsHeader, payload };
}

describe("GET /v1/customer/payment-token", () => {
  const endpoint = "/customer/payment-token";
  const request = { auth: userId, query: { registrationNumber: "AA11ABC" } };

  const mockLinkingIdAndAuth = (http: HttpFixture) => {
    http
      .domain("udp")
      .get("/identity/dvla", { headers: { "User-Id": userId } })
      .reply(200, serviceIdentityLink);

    http.gateway("dvla").get("/authenticate").reply(200, session);
  };

  const mockVehicles = (http: HttpFixture, status: number, body?: unknown) => {
    http
      .gateway("dvla")
      .get("/customer/vehicles", {
        headers: { auth: token },
        query: { linkingId },
      })
      .reply(status, body);
  };

  it("returns 200 with a signed and encrypted payment token", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);

    const result = await handler(
      sdk.event.get(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);

    const { expiresAt, jweHeader, jwsHeader, payload } =
      await readToken(result);

    expect(jweHeader).toMatchObject({
      alg: "ECDH-ES+A256KW",
      enc: "A256GCM",
      cty: "JWT",
      kid: ENCRYPTION_KID,
    });
    expect(jwsHeader).toStrictEqual({
      alg: "ES256",
      typ: "JWT",
      kid: "test-signing-key",
    });
    expect(payload).toMatchObject({ linking_id: linkingId, vrm: "AA11ABC" });
    expect(typeof payload.jti).toBe("string");
    expect(typeof payload.nonce).toBe("string");
    expect(payload.exp).toBe((payload.iat ?? 0) + 120);
    expect(expiresAt).toBe(new Date((payload.exp ?? 0) * 1000).toISOString());
  });

  it("gives repeat requests for the same tax period the same nonce", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    mockVehicles(http, 200, createCustomerVehicles());
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, jwks)
      .reply(200, jwks);

    const first = await readToken(
      await handler(sdk.event.get(endpoint, request), sdk.context()),
    );
    const second = await readToken(
      await handler(sdk.event.get(endpoint, request), sdk.context()),
    );

    expect(second.payload.nonce).toBe(first.payload.nonce);
    expect(second.payload.jti).not.toBe(first.payload.jti);
  });

  it("gives a new tax period a new nonce", async ({ http, sdk }) => {
    mockLinkingIdAndAuth(http);
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    mockVehicles(
      http,
      200,
      createCustomerVehicles({ taxedUntil: "2028-01-01" }),
    );
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, jwks)
      .reply(200, jwks);

    const first = await readToken(
      await handler(sdk.event.get(endpoint, request), sdk.context()),
    );
    const second = await readToken(
      await handler(sdk.event.get(endpoint, request), sdk.context()),
    );

    expect(second.payload.nonce).not.toBe(first.payload.nonce);
  });

  it.for([
    { reason: "cannot find the link", upstream: 404, expected: 404 },
    { reason: "fails unexpectedly", upstream: 500, expected: 502 },
  ])(
    "returns $expected when the UDP get identity link integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      http.gateway("dvla").get("/authenticate").reply(200, session);
      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(upstream);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([
    { reason: "returns a bad request", upstream: 400, expected: 400 },
    { reason: "cannot find the vehicle", upstream: 404, expected: 404 },
    { reason: "is rate limited", upstream: 429, expected: 429 },
    { reason: "fails unexpectedly", upstream: 500, expected: 502 },
  ])(
    "returns $expected without a token when the DVLA get vehicles integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, upstream);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);
      expect(mockKmsSend).not.toHaveBeenCalled();
    },
  );

  it("returns 502 when the DVLA JWKS cannot be fetched", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    http.gateway("dvla").get("/well-known-jwks").reply(500);

    const result = await handler(
      sdk.event.get(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });

  it("returns 502 when the DVLA JWKS only has an RSA encryption key", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, { keys: jwks.keys.filter(({ kty }) => kty === "RSA") });

    const result = await handler(
      sdk.event.get(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });

  it("returns 502 when the DVLA JWKS has no encryption key", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, { keys: jwks.keys.filter(({ use }) => use !== "enc") });

    const result = await handler(
      sdk.event.get(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });

  describe("choosing DVLA's encryption key", () => {
    const p256Key = () => {
      const key = jwks.keys.find(({ kid }) => kid === ENCRYPTION_KID);
      if (!key) throw new Error("No P-256 key in the test JWKS");
      return key;
    };

    const mockRequestWithJwks = (http: HttpFixture, keys: jose.JWK[]) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http.gateway("dvla").get("/well-known-jwks").reply(200, { keys });
    };

    it("uses a P-256 key with no use field when its alg is ECDH-ES+A256KW", async ({
      http,
      sdk,
    }) => {
      const { use: _use, ...withoutUse } = p256Key();

      mockRequestWithJwks(http, [withoutUse]);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(200);
      const { jweHeader } = await readToken(result);
      expect(jweHeader.kid).toBe(ENCRYPTION_KID);
    });

    it("returns 502 for a P-256 key with neither use nor alg, which could be a signing key", async ({
      http,
      sdk,
    }) => {
      const { use: _use, alg: _alg, ...bare } = p256Key();

      mockRequestWithJwks(http, [bare]);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(502);
    });

    it("returns 502 when DVLA's P-256 key cannot be imported", async ({
      http,
      sdk,
    }) => {
      mockRequestWithJwks(http, [{ ...p256Key(), x: "not-a-coordinate" }]);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(502);
    });
  });

  it("returns 500 when KMS fails to sign the token", async ({ http, sdk }) => {
    mockLinkingIdAndAuth(http);
    mockVehicles(http, 200, createCustomerVehicles());
    http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);
    mockKmsSend.mockImplementation(({ command, input }: MockCommand) => {
      if (command === "Sign") throw new Error("KMS unavailable");

      return { Mac: Buffer.from(input.Message) };
    });

    const result = await handler(
      sdk.event.get(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(500);
  });
  describe("without KMS keys configured", () => {
    beforeEach(() => {
      vi.stubEnv("paymentTokenSigningKey", undefined);
      vi.stubEnv("paymentTokenNonceKey", undefined);
      // Dev keys are only allowed on personal and PR stages
      vi.stubEnv("FLEX_ENVIRONMENT", "pr-123");
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    const jwksWithoutEncryptionKey = () => ({
      keys: jwks.keys.filter(({ use }) => use !== "enc"),
    });

    it("signs and encrypts with the dev keys when DVLA's JWKS has no encryption key", async ({
      http,
      sdk,
    }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(200);

      const { token } = JSON.parse(result.body) as { token: string };
      const { jweHeader, jwsHeader, payload } =
        await readDevPaymentToken(token);

      expect(jweHeader).toMatchObject({
        alg: "ECDH-ES+A256KW",
        enc: "A256GCM",
        kid: DEV_ENCRYPTION_KID,
      });
      expect(jwsHeader).toMatchObject({ alg: "ES256", kid: DEV_SIGNING_KID });
      expect(payload).toMatchObject({ linking_id: linkingId, vrm: "AA11ABC" });
      expect(mockKmsSend).not.toHaveBeenCalled();
    });

    it("derives the nonce from the dev seed", async ({ http, sdk }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );
      const { token } = JSON.parse(result.body) as { token: string };
      const { payload } = await readDevPaymentToken(token);

      const expectedNonce = nodeCrypto
        .createHmac("sha256", deriveDevPaymentTokenKeys().nonceSecret)
        .update(`v2|${linkingId}|12345|2027-01-01`)
        .digest("base64url");

      expect(payload.nonce).toBe(expectedNonce);
    });

    it("falls back to the dev encryption key when DVLA's JWKS cannot be fetched", async ({
      http,
      sdk,
    }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http.gateway("dvla").get("/well-known-jwks").reply(500);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(200);

      const { token } = JSON.parse(result.body) as { token: string };
      const { jweHeader } = await readDevPaymentToken(token);

      expect(jweHeader.kid).toBe(DEV_ENCRYPTION_KID);
    });

    it("still encrypts to DVLA's key when their JWKS has one", async ({
      http,
      sdk,
    }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );
      const { token } = JSON.parse(result.body) as { token: string };

      const { plaintext, protectedHeader } = await jose.compactDecrypt(
        token,
        encryptionPrivateKey,
      );
      const { protectedHeader: jwsHeader } = await jose.jwtVerify(
        new TextDecoder().decode(plaintext),
        deriveDevPaymentTokenKeys().signing.publicKey,
      );

      expect(protectedHeader).toMatchObject({
        alg: "ECDH-ES+A256KW",
        kid: ENCRYPTION_KID,
      });
      expect(jwsHeader.kid).toBe(DEV_SIGNING_KID);
    });

    it("uses the seed from FLEX_DVLA_PAYMENT_TOKEN_DEV_SEED when set", async ({
      http,
      sdk,
    }) => {
      vi.stubEnv("FLEX_DVLA_PAYMENT_TOKEN_DEV_SEED", "another-seed");

      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, createCustomerVehicles());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );
      const { token } = JSON.parse(result.body) as { token: string };

      await expect(readDevPaymentToken(token)).rejects.toThrow();
      await expect(
        readDevPaymentToken(token, "another-seed"),
      ).resolves.toBeDefined();
    });

    it.for(["development", "staging", "production", undefined])(
      "returns 500 instead of using dev keys when FLEX_ENVIRONMENT is %s",
      async (stage, { http, sdk }) => {
        vi.stubEnv("FLEX_ENVIRONMENT", stage);
        // Turn the route on, as it would be once the KMS keys exist
        vi.stubEnv("paymentTokenEnabled", "true");

        mockLinkingIdAndAuth(http);
        mockVehicles(http, 200, createCustomerVehicles());

        const result = await handler(
          sdk.event.get(endpoint, request),
          sdk.context(),
        );

        expect(result.statusCode).toBe(500);
      },
    );
  });
  describe("paymentTokenEnabled feature flag", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it.for(["staging", "production"])(
      "returns 404 in %s without calling UDP or DVLA",
      async (stage, { sdk }) => {
        vi.stubEnv("FLEX_ENVIRONMENT", stage);

        // No HTTP mocks, so any call to UDP or DVLA would fail the test
        const result = await handler(
          sdk.event.get(endpoint, request),
          sdk.context(),
        );

        expect(result.statusCode).toBe(404);
        expect(mockKmsSend).not.toHaveBeenCalled();
      },
    );

    it("returns 404 when switched off with an environment variable", async ({
      sdk,
    }) => {
      vi.stubEnv("paymentTokenEnabled", "false");

      const result = await handler(
        sdk.event.get(endpoint, request),
        sdk.context(),
      );

      expect(result.statusCode).toBe(404);
    });
  });

  describe("registration matching", () => {
    const vehicles = {
      customerVehicles: [
        createVehicle({ vehicleId: 999, registrationNumber: "ZZ99ZZZ" }),
        createVehicle({ registrationNumber: "AA11 ABC" }),
      ],
    };

    it.for(["AA11ABC", "aa11 abc", " AA11  ABC "])(
      "creates a token for the matching vehicle when given %j",
      async (registrationNumber, { http, sdk }) => {
        mockLinkingIdAndAuth(http);
        mockVehicles(http, 200, vehicles);
        http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);

        const result = await handler(
          sdk.event.get(endpoint, {
            auth: userId,
            query: { registrationNumber },
          }),
          sdk.context(),
        );

        expect(result.statusCode).toBe(200);

        const { payload } = await readToken(result);

        // The registration in the token comes from DVLA, not the request
        expect(payload.vrm).toBe("AA11 ABC");
      },
    );

    it("returns 404 without a token when the registration is not on the user's account", async ({
      http,
      sdk,
    }) => {
      mockLinkingIdAndAuth(http);
      mockVehicles(http, 200, vehicles);

      const result = await handler(
        sdk.event.get(endpoint, {
          auth: userId,
          query: { registrationNumber: "BB22BBB" },
        }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(404);
      expect(mockKmsSend).not.toHaveBeenCalled();
    });
  });

  it.for<{ reason: string; query: Record<string, string> }>([
    { reason: "the registration is missing", query: {} },
    {
      reason: "other parameters are given",
      query: { registrationNumber: "AA11ABC", vehicleId: "12345" },
    },
    {
      reason: "the registration is too short",
      query: { registrationNumber: "A" },
    },
    {
      reason: "the registration is too long",
      query: { registrationNumber: "AA11ABCD" },
    },
    {
      reason: "the registration has other characters",
      query: { registrationNumber: "AA11-AB" },
    },
  ])("returns 400 when $reason", async ({ query }, { sdk }) => {
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, query }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(400);
  });
});
