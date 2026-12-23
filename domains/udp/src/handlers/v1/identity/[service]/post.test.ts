import * as nodeCrypto from "node:crypto";

import { it, uuid } from "@flex/testing";
import {
  createServiceId,
  createServiceIdentityLink,
  secrets,
  serviceId,
  serviceIdentityLinkRequest,
  userId,
} from "@tests/fixtures";
import * as jose from "jose";
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  vi,
} from "vitest";

import { handler } from "./post";

const MOCK_DVLA_JWT_ISSUER =
  "https://customer-account-external-ui-ext.dvla.gov.uk/govuk-app";
const MOCK_DVLA_CORRELATION_ID = "b7a1c9e0-1d2f-4a55-8c3e-0f9d7e6a5b44";
const FIRST_KEY_ARN = "arn:aws:kms:eu-west-2:123456789012:key/first-key";
const SECOND_KEY_ARN = "arn:aws:kms:eu-west-2:123456789012:key/second-key";

const { mockKmsSend } = vi.hoisted(() => {
  process.env.KMS_KEY_ID = "mock-kms-key-id";
  process.env.AWS_REGION = "eu-west-1";

  return {
    mockKmsSend: vi.fn(),
  };
});

vi.mock("@aws-sdk/client-kms", () => {
  return {
    KMSClient: class {
      send = mockKmsSend;
    },
    DecryptCommand: class {
      constructor(
        public args: { CiphertextBlob?: Uint8Array; KeyId?: string },
      ) {}
    },
  };
});

type ExtractCryptoKey = jose.GenerateKeyPairResult["privateKey"];

let privateKey: ExtractCryptoKey;
let mockJwkSetResponse: { keys: unknown[] };

let kmsPrivateKey: nodeCrypto.KeyObject;
let kmsPublicKeyPem: string;

beforeAll(async () => {
  const { privateKey: priv, publicKey: pub } = await jose.generateKeyPair(
    "PS256",
    {
      modulusLength: 2048,
    },
  );
  privateKey = priv;

  const publicJwk = await jose.exportJWK(pub);

  mockJwkSetResponse = {
    keys: [
      {
        ...publicJwk,
        use: "sig",
        alg: "PS256",
        kid: "alias/nonprod-govuk-app-jwt-signing-key",
      },
    ],
  };

  // Generate mock AWS KMS RSA Key Pair for JWE wrapping
  const rsaKeys = nodeCrypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  kmsPrivateKey = rsaKeys.privateKey;
  kmsPublicKeyPem = rsaKeys.publicKey;
});

const createMockSession = async (sub: string) => {
  const { privateKey } = await jose.generateKeyPair("PS256", {
    modulusLength: 2048,
  });
  const accessToken = await new jose.SignJWT({})
    .setProtectedHeader({
      alg: "PS256",
    })
    .setSubject(sub)
    .sign(privateKey);
  const sessionHash = nodeCrypto
    .createHmac("sha256", "test-key")
    .update(sub)
    .digest("hex");
  return {
    accessToken,
    sessionHash,
  };
};

/** Captures what the logger writes, which goes to stdout or stderr depending on level */
const captureProcessOutput = () => {
  const spies = [
    vi.spyOn(process.stdout, "write"),
    vi.spyOn(process.stderr, "write"),
  ];
  onTestFinished(() => {
    spies.forEach((spy) => {
      spy.mockRestore();
    });
  });

  return () =>
    spies
      .flatMap((spy) => spy.mock.calls.map(([chunk]) => String(chunk)))
      .join("");
};

type MockDvlaJwtOptions = {
  isExpired?: boolean;
  invalidAlg?: boolean;
  omitLinkingId?: boolean;
  omitSession?: boolean;
  expiredBySeconds?: number;
  issuer?: string;
  audience?: string;
  linkingIdExpiry?: string | null;
  omitExp?: boolean;
  omitIat?: boolean;
  /** iat = now + n (negative means in the past); exp = iat + (lifetimeSeconds ?? 60) */
  issuedInFutureBySeconds?: number;
  /** overrides the 60-second gap between iat and exp */
  lifetimeSeconds?: number;
};

const createMockDvlaJwt = async (
  linkingId: string,
  sessionHash: string,
  options?: MockDvlaJwtOptions,
) => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const alg = options?.invalidAlg ? "RS256" : "PS256";
  const lifetime = options?.lifetimeSeconds ?? 60;

  // Determine iat and exp according to the requested scenario
  let iat: number;
  let exp: number;

  if (options?.issuedInFutureBySeconds !== undefined) {
    iat = nowSeconds + options.issuedInFutureBySeconds;
    exp = iat + lifetime;
  } else {
    const expiredBySeconds = options?.isExpired
      ? 3600
      : options?.expiredBySeconds;
    exp =
      expiredBySeconds === undefined
        ? nowSeconds + 60
        : nowSeconds - expiredBySeconds;
    iat = exp - lifetime;
  }

  const payload: Record<string, string | number | null> = {
    iss: options?.issuer ?? MOCK_DVLA_JWT_ISSUER,
    correlation_id: MOCK_DVLA_CORRELATION_ID,
  };

  if (!options?.omitSession) {
    payload.session = sessionHash;
  }

  if (!options?.omitLinkingId) {
    payload.linking_id = linkingId;
  }

  if (options?.linkingIdExpiry !== undefined) {
    payload.linking_id_expiry = options.linkingIdExpiry;
  }

  const jwtSigner = new jose.SignJWT(payload).setProtectedHeader({
    alg,
    typ: "JWT",
    kid: "alias/nonprod-govuk-app-jwt-signing-key",
  });

  if (!options?.omitIat) {
    jwtSigner.setIssuedAt(iat);
  }

  if (!options?.omitExp) {
    jwtSigner.setExpirationTime(exp);
  }

  if (options?.invalidAlg) {
    const { privateKey: badPriv } = await jose.generateKeyPair("RS256");
    return await jwtSigner.sign(badPriv);
  }

  return await jwtSigner.sign(privateKey);
};

const createMockDvlaJwe = async (
  linkingId: string,
  sessionHash: string,
  options?: MockDvlaJwtOptions,
) => {
  const signedJwt = await createMockDvlaJwt(linkingId, sessionHash, options);

  const publicKey = await jose.importSPKI(kmsPublicKeyPem, "RSA-OAEP");

  return await new jose.CompactEncrypt(new TextEncoder().encode(signedJwt))
    .setProtectedHeader({ alg: "RSA-OAEP", enc: "A256GCM" })
    .encrypt(publicKey);
};

describe("POST /v1/identity/:service", () => {
  const dvlaService = "dvla";
  const targetDvlaEndpoint = `/identity/${dvlaService}`;
  const jwksPath = "/well-known-jwks";

  interface MockCommand {
    args?: { CiphertextBlob?: Uint8Array; KeyId?: string };
    CiphertextBlob?: Uint8Array;
  }

  const decryptWithMockKmsKey = (command: MockCommand) => {
    const ciphertextBlob =
      command.args?.CiphertextBlob ?? command.CiphertextBlob;

    if (!ciphertextBlob) {
      throw new Error(
        "Mock Error: CiphertextBlob was missing in KMS DecryptCommand",
      );
    }

    const decryptedCek = nodeCrypto.privateDecrypt(
      {
        key: kmsPrivateKey,
        padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha1",
      },
      Buffer.from(ciphertextBlob),
    );

    return Promise.resolve({
      Plaintext: new Uint8Array(decryptedCek),
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockKmsSend.mockImplementation(decryptWithMockKmsKey);
  });

  it("returns 403 Forbidden when service is not DVLA", async ({ sdk }) => {
    const sub = uuid;
    const { accessToken } = await createMockSession(sub);

    const result = await handler(
      sdk.event.post("/identity/other-service", {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: "other-service" },
        headers: {
          "x-linking-token": serviceId,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(403);
  });

  it("returns 201 when the service identity is successfully linked for DVLA", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`)
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
    expect(mockKmsSend).toHaveBeenCalledTimes(1);
  });

  it("passes expiresAt to udpCreateIdentity when linking_id_expiry is present in the token", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const linkingIdExpiry = new Date(Date.now() + 86_400_000).toISOString();
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      linkingIdExpiry,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`, {
        body: {
          appId: userId,
          expiresAt: Math.floor(Date.parse(linkingIdExpiry) / 1000),
        },
      })
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
  });

  it("returns 401 and logs an error with reason when linking_id_expiry is in the past", async ({
    http,
    sdk,
  }) => {
    const captureLogs = captureProcessOutput();
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    // An expiry 1 second in the past
    const pastExpiry = new Date(Date.now() - 1000).toISOString();
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      linkingIdExpiry: pastExpiry,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
    // udpCreateIdentity must not have been called (no HTTP POST mock was set up)
    const logs = captureLogs();
    expect(logs).toContain("DVLA linking_id_expiry is unusable");
    expect(logs).toContain(MOCK_DVLA_CORRELATION_ID);
    expect(logs).toContain('"reason":"expired"');
    // The raw claim value must not appear in any log
    expect(logs).not.toContain(pastExpiry);
  });

  it("returns 401 and logs an error with reason when linking_id_expiry is malformed", async ({
    http,
    sdk,
  }) => {
    const captureLogs = captureProcessOutput();
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const malformedExpiry = "not-a-date";
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      linkingIdExpiry: malformedExpiry,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
    const logs = captureLogs();
    expect(logs).toContain("DVLA linking_id_expiry is unusable");
    expect(logs).toContain(MOCK_DVLA_CORRELATION_ID);
    expect(logs).toContain('"reason":"malformed"');
    // The raw claim value must not appear in any log
    expect(logs).not.toContain(malformedExpiry);
  });

  it("returns 201 with expiresAt capped at one year and logs a warning when linking_id_expiry is more than a year away", async ({
    http,
    sdk,
  }) => {
    const captureLogs = captureProcessOutput();
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    // Two years from now — well beyond the cap
    const twoYearsExpiry = new Date(
      Date.now() + 2 * 365 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      linkingIdExpiry: twoYearsExpiry,
    });

    // The capped expiresAt is computed the same way as parseLinkingIdExpiry: now + ONE_YEAR_S
    const ONE_YEAR_S = 365 * 24 * 60 * 60;
    const cappedExpiresAt = Math.floor(Date.now() / 1000) + ONE_YEAR_S;

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`, {
        body: {
          appId: userId,
          expiresAt: cappedExpiresAt,
        },
      })
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
    const logs = captureLogs();
    expect(logs).toContain(
      "DVLA linking_id_expiry is more than a year away, so it has been capped at a year",
    );
    // The raw claim value must not appear in any log
    expect(logs).not.toContain(twoYearsExpiry);
  });

  it.for([
    { claim: "absent", linkingIdExpiry: undefined },
    { claim: "null", linkingIdExpiry: null },
  ])(
    "returns 201 with no expiresAt and logs info when linking_id_expiry is $claim",
    async ({ linkingIdExpiry }, { http, sdk }) => {
      const captureLogs = captureProcessOutput();
      const sub = uuid;
      const { accessToken, sessionHash } = await createMockSession(sub);
      const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
        linkingIdExpiry,
      });

      http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

      http
        .gateway("udp")
        .get(`/identity/${dvlaService}`, {
          headers: { "User-Id": userId },
        })
        .reply(404);
      // No expiresAt in the POST body, so the gateway applies its default
      http
        .gateway("udp")
        .post(`/identity/${dvlaService}/${serviceId}`, {
          body: { appId: userId },
        })
        .reply(201);

      const result = await handler(
        sdk.event.post(targetDvlaEndpoint, {
          auth: userId,
          body: serviceIdentityLinkRequest,
          params: { service: dvlaService },
          headers: {
            "x-linking-token": dvlaJweToken,
            Authorization: accessToken,
          },
        }),
        sdk.context({ secrets }),
      );

      expect(result.statusCode).toBe(201);
      const logs = captureLogs();
      expect(logs).toContain(
        "DVLA linking token has no linking_id_expiry, so the default link expiry applies",
      );
    },
  );

  it("returns 201 when the linking token is encrypted to the second listed key", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

    // KMS rejects ciphertext that was encrypted to a different key
    mockKmsSend.mockImplementation((command: MockCommand) =>
      command.args?.KeyId === SECOND_KEY_ARN
        ? decryptWithMockKmsKey(command)
        : Promise.reject(new Error("InvalidCiphertextException")),
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`)
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
    expect(
      mockKmsSend.mock.calls.map(
        (call) => (call[0] as MockCommand).args?.KeyId,
      ),
    ).toEqual([FIRST_KEY_ARN, SECOND_KEY_ARN]);
  });

  it("returns 400 Bad Request when the linking token is not encrypted to any listed key", async ({
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

    mockKmsSend.mockRejectedValue(new Error("InvalidCiphertextException"));

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(400);
    expect(mockKmsSend).toHaveBeenCalledTimes(2);
  });

  it("returns 401 Unauthorized when the DVLA linking token has expired", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const expiredDvlaJweToken = await createMockDvlaJwe(
      serviceId,
      sessionHash,
      { isExpired: true },
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": expiredDvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 Unauthorized when token signature algorithm does not match JWK parameters", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const invalidAlgJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      invalidAlg: true,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": invalidAlgJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 Unauthorized when the provided issuer does not match the DVLA JWT issuer", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);

    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      issuer: "https://unknown-issuer.dvla.gov.uk",
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          Authorization: accessToken,
          "x-linking-token": dvlaJweToken,
        },
      }),
      sdk.context({ secrets }),
    );
    expect(result.statusCode).toBe(401);
  });

  it("returns 502 Bad Gateway when fetching the DVLA well-known JWK endpoint fails", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

    http.gateway("dvla").get(jwksPath).reply(500);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(502);
  });

  it("returns 400 Bad Request when the JWE token format is invalid (not 5 parts)", async ({
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken } = await createMockSession(sub);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": "eyJhbGciOi.InvalidToken",
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(400);
  });

  it("returns 400 Bad Request when essential JWE token blocks are empty", async ({
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken } = await createMockSession(sub);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": "part1.part2..part4.part5",
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(400);
  });

  it("returns 500 Internal Server Error when KMS fails to return a decrypted Plaintext CEK", async ({
    sdk,
  }) => {
    mockKmsSend.mockResolvedValueOnce({ Plaintext: undefined });

    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const validJwe = await createMockDvlaJwe(serviceId, sessionHash);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: { "x-linking-token": validJwe, Authorization: accessToken },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(500);
  });

  it("returns 400 Bad Request when internal AES-GCM decryption fails (tampered payload)", async ({
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const validJwe = await createMockDvlaJwe(serviceId, sessionHash);

    const parts = validJwe.split(".");
    parts[3] = "tampered_ciphertext_to_break_decryption_completely";
    const tamperedJwe = parts.join(".");

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": tamperedJwe,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(400);
  });

  it("returns 401 when the decrypted JWT is missing the linking_id claim", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const tokenWithoutLinkingId = await createMockDvlaJwe(
      serviceId,
      sessionHash,
      { omitLinkingId: true },
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": tokenWithoutLinkingId,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 when the calculated session hash doesn't match the provided one", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken } = await createMockSession(sub);
    const tokenWithMismatchedHash = await createMockDvlaJwe(
      serviceId,
      "mismatched-hash",
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": tokenWithMismatchedHash,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 201 when the DVLA linking token expired within the clock tolerance", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      expiredBySeconds: 5,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);
    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`)
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
  });

  it("returns 401 when the DVLA linking token expired beyond the clock tolerance", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      expiredBySeconds: 15,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 when the DVLA linking token has no exp claim", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      omitExp: true,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 when the DVLA linking token has no iat claim", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      omitIat: true,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 201 when iat is in the future within the clock tolerance", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      issuedInFutureBySeconds: 5,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);
    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, {
        headers: { "User-Id": userId },
      })
      .reply(404);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`)
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
  });

  it("returns 401 when iat is in the future beyond the clock tolerance", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      issuedInFutureBySeconds: 15,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("returns 401 when the token is older than 60 seconds even though exp has not passed", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    // Issued 120s ago with a 3600s lifetime: exp is still in the future, but iat is too old
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      issuedInFutureBySeconds: -120,
      lifetimeSeconds: 3600,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("does not log the decrypted token payload when verification fails", async ({
    http,
    sdk,
  }) => {
    const captureLogs = captureProcessOutput();
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      issuer: "https://unknown-issuer.dvla.gov.uk",
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
    const logs = captureLogs();
    expect(logs).toContain("Failed to verify internal JWT signature");
    expect(logs).not.toContain(serviceId);
    expect(logs).not.toContain(sessionHash);
  });

  it("returns 401 when the DVLA linking token has no session claim", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const tokenWithoutSession = await createMockDvlaJwe(
      serviceId,
      sessionHash,
      {
        omitSession: true,
      },
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": tokenWithoutSession,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
  });

  it("logs the DVLA correlation ID but not the session hashes when the session hash doesn't match", async ({
    http,
    sdk,
  }) => {
    const captureLogs = captureProcessOutput();
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const tokenWithMismatchedHash = await createMockDvlaJwe(
      serviceId,
      "mismatched-hash",
    );

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": tokenWithMismatchedHash,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(401);
    const logs = captureLogs();
    expect(logs).toContain(MOCK_DVLA_CORRELATION_ID);
    expect(logs).not.toContain("mismatched-hash");
    expect(logs).not.toContain(sessionHash);
  });

  it("returns 204 and refreshes the expiry when the service identity is already linked with the same ID", async ({
    http,
    sdk,
  }) => {
    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const linkingIdExpiry = new Date(Date.now() + 86_400_000).toISOString();
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash, {
      linkingIdExpiry,
    });

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    const dvlaLink = createServiceIdentityLink({
      serviceId,
      serviceName: dvlaService,
    });

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, { headers: { "User-Id": userId } })
      .reply(200, dvlaLink);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`, {
        body: {
          appId: userId,
          expiresAt: Math.floor(Date.parse(linkingIdExpiry) / 1000),
        },
      })
      .reply(200);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(204);
    expect(result.body).toBe("");
  });

  it("returns 201 when an existing service identity is unlinked and replaced with a new ID", async ({
    http,
    sdk,
  }) => {
    const oldServiceId = createServiceId("test-old-service-id");
    const existingServiceIdentity = createServiceIdentityLink({
      serviceId: oldServiceId,
      serviceName: dvlaService,
    });

    const sub = uuid;
    const { accessToken, sessionHash } = await createMockSession(sub);
    const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

    http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

    http
      .gateway("udp")
      .get(`/identity/${dvlaService}`, { headers: { "User-Id": userId } })
      .reply(200, existingServiceIdentity);
    http
      .gateway("udp")
      .delete(`/identity/${dvlaService}/${oldServiceId}`)
      .reply(204);
    http
      .gateway("udp")
      .post(`/identity/${dvlaService}/${serviceId}`)
      .reply(201);

    const result = await handler(
      sdk.event.post(targetDvlaEndpoint, {
        auth: userId,
        body: serviceIdentityLinkRequest,
        params: { service: dvlaService },
        headers: {
          "x-linking-token": dvlaJweToken,
          Authorization: accessToken,
        },
      }),
      sdk.context({ secrets }),
    );

    expect(result.statusCode).toBe(201);
    expect(result.body).toBe("");
  });

  it.for([{ reason: "fails unexpectedly", upstream: 500, expected: 502 }])(
    "returns $expected when the UDP get service identity link integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      const sub = uuid;
      const { accessToken, sessionHash } = await createMockSession(sub);
      const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

      http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

      http
        .gateway("udp")
        .get(`/identity/${dvlaService}`, {
          headers: { "User-Id": userId },
        })
        .reply(upstream);

      const result = await handler(
        sdk.event.post(targetDvlaEndpoint, {
          auth: userId,
          body: serviceIdentityLinkRequest,
          params: { service: dvlaService },
          headers: {
            "x-linking-token": dvlaJweToken,
            Authorization: accessToken,
          },
        }),
        sdk.context({ secrets }),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([
    { reason: "cannot find the old link", upstream: 404, expected: 502 },
    { reason: "fails unexpectedly", upstream: 500, expected: 502 },
  ])(
    "returns $expected when the UDP delete service identity link integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      const sub = uuid;
      const { accessToken, sessionHash } = await createMockSession(sub);
      const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

      const oldServiceId = createServiceId("test-old-service-id");
      const existingServiceIdentity = createServiceIdentityLink({
        serviceId: oldServiceId,
        serviceName: dvlaService,
      });

      http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

      http
        .gateway("udp")
        .get(`/identity/${dvlaService}`, { headers: { "User-Id": userId } })
        .reply(200, existingServiceIdentity);

      http
        .gateway("udp")
        .delete(`/identity/${dvlaService}/${oldServiceId}`)
        .reply(upstream);

      const result = await handler(
        sdk.event.post(targetDvlaEndpoint, {
          auth: userId,
          body: serviceIdentityLinkRequest,
          params: { service: dvlaService },
          headers: {
            "x-linking-token": dvlaJweToken,
            Authorization: accessToken,
          },
        }),
        sdk.context({ secrets }),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([{ reason: "fails unexpectedly", upstream: 500, expected: 502 }])(
    "returns $expected when the UDP create service identity integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      const sub = uuid;
      const { accessToken, sessionHash } = await createMockSession(sub);
      const dvlaJweToken = await createMockDvlaJwe(serviceId, sessionHash);

      http.gateway("dvla").get(jwksPath).reply(200, mockJwkSetResponse);

      http
        .gateway("udp")
        .get(`/identity/${dvlaService}`, { headers: { "User-Id": userId } })
        .reply(404);

      http
        .gateway("udp")
        .post(`/identity/${dvlaService}/${serviceId}`)
        .reply(upstream);

      const result = await handler(
        sdk.event.post(targetDvlaEndpoint, {
          auth: userId,
          body: serviceIdentityLinkRequest,
          params: { service: dvlaService },
          headers: {
            "x-linking-token": dvlaJweToken,
            Authorization: accessToken,
          },
        }),
        sdk.context({ secrets }),
      );

      expect(result.statusCode).toBe(expected);
    },
  );
});
