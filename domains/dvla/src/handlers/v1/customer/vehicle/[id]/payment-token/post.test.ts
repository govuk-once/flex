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

import { handler } from "./post";

const NONCE_SECRET = "test-nonce-secret"; // pragma: allowlist secret
const ENCRYPTION_KID = "dvla-enc-2026-12";

const { mockKmsSend } = vi.hoisted(() => ({ mockKmsSend: vi.fn() }));

vi.mock("@aws-sdk/client-kms", () => ({
  KMSClient: class {
    send = mockKmsSend;
  },
  SignCommand: class {
    readonly command = "Sign";
    constructor(public input: { Message: Uint8Array }) {}
  },
  GenerateMacCommand: class {
    readonly command = "GenerateMac";
    constructor(public input: { Message: Uint8Array }) {}
  },
}));

interface MockCommand {
  command: "Sign" | "GenerateMac";
  input: { Message: Uint8Array };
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

  const encryptionKeys = nodeCrypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  encryptionPrivateKey = encryptionKeys.privateKey;

  const { publicKey: dvlaSigningPublicKey } = nodeCrypto.generateKeyPairSync(
    "rsa",
    { modulusLength: 2048 },
  );

  jwks = {
    keys: [
      {
        ...(await jose.exportJWK(dvlaSigningPublicKey)),
        use: "sig",
        alg: "PS256",
        kid: "dvla-sig",
      },
      {
        ...(await jose.exportJWK(encryptionKeys.publicKey)),
        use: "enc",
        alg: "RSA-OAEP-256",
        kid: ENCRYPTION_KID,
      },
    ],
  };
});

beforeEach(() => {
  // Stand in for KMS with real keys so the token can be decrypted and verified
  mockKmsSend.mockImplementation(({ command, input }: MockCommand) => {
    if (command === "Sign") {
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

const createCustomerVehicle = (overrides = {}) => ({
  customerVehicleDetails: {
    vehicleId: 12345,
    registrationNumber: "AA11ABC",
    make: "FORD",
    motStatus: "Valid",
    taxStatus: "Taxed",
    taxedUntil: "2027-01-01",
    dateOfFirstRegistration: "2020-01-01",
    fuelType: "PETROL",
    colour: "BLACK",
    ...overrides,
  },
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
    { issuer: "flex", audience: "dvla-payments" },
  );

  return { expiresAt, jweHeader: protectedHeader, jwsHeader, payload };
}

describe("POST /v1/customer/vehicle/:id/payment-token", () => {
  const endpoint = "/customer/vehicle/:id/payment-token";
  const vehicleId = "12345";
  const request = { auth: userId, params: { id: vehicleId } };

  const mockLinkingIdAndAuth = (http: HttpFixture) => {
    http
      .domain("udp")
      .get("/identity/dvla", { headers: { "User-Id": userId } })
      .reply(200, serviceIdentityLink);

    http.gateway("dvla").get("/authenticate").reply(200, session);
  };

  const mockVehicle = (http: HttpFixture, status: number, body?: unknown) => {
    http
      .gateway("dvla")
      .get(`/customer/vehicle/${vehicleId}`, {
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
    mockVehicle(http, 200, createCustomerVehicle());
    http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);

    const result = await handler(
      sdk.event.post(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);

    const { expiresAt, jweHeader, jwsHeader, payload } =
      await readToken(result);

    expect(jweHeader).toStrictEqual({
      alg: "RSA-OAEP-256",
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
    mockVehicle(http, 200, createCustomerVehicle());
    mockVehicle(http, 200, createCustomerVehicle());
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, jwks)
      .reply(200, jwks);

    const first = await readToken(
      await handler(sdk.event.post(endpoint, request), sdk.context()),
    );
    const second = await readToken(
      await handler(sdk.event.post(endpoint, request), sdk.context()),
    );

    expect(second.payload.nonce).toBe(first.payload.nonce);
    expect(second.payload.jti).not.toBe(first.payload.jti);
  });

  it("gives a new tax period a new nonce", async ({ http, sdk }) => {
    mockLinkingIdAndAuth(http);
    mockLinkingIdAndAuth(http);
    mockVehicle(http, 200, createCustomerVehicle());
    mockVehicle(http, 200, createCustomerVehicle({ taxedUntil: "2028-01-01" }));
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, jwks)
      .reply(200, jwks);

    const first = await readToken(
      await handler(sdk.event.post(endpoint, request), sdk.context()),
    );
    const second = await readToken(
      await handler(sdk.event.post(endpoint, request), sdk.context()),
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
        sdk.event.post(endpoint, request),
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
    "returns $expected without a token when the DVLA get vehicle integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      mockLinkingIdAndAuth(http);
      mockVehicle(http, upstream);

      const result = await handler(
        sdk.event.post(endpoint, request),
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
    mockVehicle(http, 200, createCustomerVehicle());
    http.gateway("dvla").get("/well-known-jwks").reply(500);

    const result = await handler(
      sdk.event.post(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });

  it("returns 502 when the DVLA JWKS has no encryption key", async ({
    http,
    sdk,
  }) => {
    mockLinkingIdAndAuth(http);
    mockVehicle(http, 200, createCustomerVehicle());
    http
      .gateway("dvla")
      .get("/well-known-jwks")
      .reply(200, { keys: jwks.keys.filter(({ use }) => use !== "enc") });

    const result = await handler(
      sdk.event.post(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });

  it("returns 500 when KMS fails to sign the token", async ({ http, sdk }) => {
    mockLinkingIdAndAuth(http);
    mockVehicle(http, 200, createCustomerVehicle());
    http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);
    mockKmsSend.mockImplementation(({ command, input }: MockCommand) => {
      if (command === "Sign") throw new Error("KMS unavailable");

      return { Mac: Buffer.from(input.Message) };
    });

    const result = await handler(
      sdk.event.post(endpoint, request),
      sdk.context(),
    );

    expect(result.statusCode).toBe(500);
  });
  describe("without KMS keys configured", () => {
    beforeEach(() => {
      vi.stubEnv("paymentTokenSigningKey", undefined);
      vi.stubEnv("paymentTokenNonceKey", undefined);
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
      mockVehicle(http, 200, createCustomerVehicle());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.post(endpoint, request),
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
      mockVehicle(http, 200, createCustomerVehicle());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.post(endpoint, request),
        sdk.context(),
      );
      const { token } = JSON.parse(result.body) as { token: string };
      const { payload } = await readDevPaymentToken(token);

      const expectedNonce = nodeCrypto
        .createHmac("sha256", deriveDevPaymentTokenKeys().nonceSecret)
        .update(`v1|${linkingId}|12345|Taxed|2027-01-01`)
        .digest("base64url");

      expect(payload.nonce).toBe(expectedNonce);
    });

    it("falls back to the dev encryption key when DVLA's JWKS cannot be fetched", async ({
      http,
      sdk,
    }) => {
      mockLinkingIdAndAuth(http);
      mockVehicle(http, 200, createCustomerVehicle());
      http.gateway("dvla").get("/well-known-jwks").reply(500);

      const result = await handler(
        sdk.event.post(endpoint, request),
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
      mockVehicle(http, 200, createCustomerVehicle());
      http.gateway("dvla").get("/well-known-jwks").reply(200, jwks);

      const result = await handler(
        sdk.event.post(endpoint, request),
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
        alg: "RSA-OAEP-256",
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
      mockVehicle(http, 200, createCustomerVehicle());
      http
        .gateway("dvla")
        .get("/well-known-jwks")
        .reply(200, jwksWithoutEncryptionKey());

      const result = await handler(
        sdk.event.post(endpoint, request),
        sdk.context(),
      );
      const { token } = JSON.parse(result.body) as { token: string };

      await expect(readDevPaymentToken(token)).rejects.toThrow();
      await expect(
        readDevPaymentToken(token, "another-seed"),
      ).resolves.toBeDefined();
    });

    it.for(["staging", "production"])(
      "returns 500 instead of using dev keys in %s",
      async (stage, { http, sdk }) => {
        vi.stubEnv("FLEX_ENVIRONMENT", stage);

        mockLinkingIdAndAuth(http);
        mockVehicle(http, 200, createCustomerVehicle());

        const result = await handler(
          sdk.event.post(endpoint, request),
          sdk.context(),
        );

        expect(result.statusCode).toBe(500);
      },
    );
  });
});
