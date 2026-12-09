import { createHmac, randomUUID, sign } from "node:crypto";

import {
  GenerateMacCommand,
  KMSClient,
  SignCommand,
} from "@aws-sdk/client-kms";
import { config } from "@domain";
import type { InferRouteContext } from "@flex/sdk";
import { isPersistentEnvironment } from "@flex/utils";
import type { JwkSetSchema, PaymentToken } from "@schemas/payment-token";
import type { CustomerVehiclesSchema } from "@schemas/vehicle";
import createHttpError from "http-errors";
import * as jose from "jose";
import type { z } from "zod";

import {
  DEFAULT_DEV_SEED,
  deriveDevPaymentTokenKeys,
  type DevPaymentTokenKeys,
} from "./payment-token-dev-keys";

type PaymentTokenContext = InferRouteContext<
  typeof config,
  "GET /v1/customer/payment-token"
>;

type Logger = PaymentTokenContext["logger"];

/** The fields of a vehicle in the user's vehicle list that the token needs */
export type PaymentTokenVehicle = Pick<
  z.output<typeof CustomerVehiclesSchema>["customerVehicles"][number],
  "vehicleId" | "registrationNumber" | "taxedUntil"
>;

type NonceInputs = Pick<PaymentTokenVehicle, "vehicleId" | "taxedUntil">;

type Jwk = z.output<typeof JwkSetSchema>["keys"][number];
type EcJwk = Extract<Jwk, { kty: "EC" }>;

/**
 * TODO: confirm claim names, issuer and audience with DVLA
 */
const ISSUER = "urn:gds:flex:dvla-payment-token";
const AUDIENCE = "dvla-payments";
const TOKEN_TTL_SECONDS = 120;

/** Bump when the nonce inputs change so new nonces never collide with old ones */
const NONCE_VERSION = "v2";

/**
 * Elliptic curve (P-256) algorithms throughout, so no RSA keys are needed.
 * DVLA's JWKS must therefore publish a P-256 encryption key.
 */
const ENCRYPTION_ALG = "ECDH-ES+A256KW";
const ENCRYPTION_CURVE = "P-256";
const CONTENT_ENCRYPTION = "A256GCM";
const SIGNING_ALG = "ES256";
const P256_COORDINATE_LENGTH = 32;

const kmsClient = new KMSClient({ region: process.env.AWS_REGION });

interface EncryptionKey {
  kid: string;
  key: CryptoKey | jose.KeyObject;
}

/**
 * Signs with, and derives nonces from, either the KMS keys or the dev keys.
 * `sign` returns the signature in the form JWS expects.
 */
interface TokenKeys {
  signingKid: string;
  sign: (signingInput: Buffer) => Promise<Buffer>;
  mac: (message: Buffer) => Promise<Buffer>;
  /** Set only for dev keys: used when DVLA's JWKS has no usable key */
  fallbackEncryptionKey?: EncryptionKey;
}

/**
 * The keys don't change for the life of the Lambda, so they're built once.
 * `config` records what they were built from, so a change rebuilds them.
 */
let tokenKeysCache: { config: string; keys: TokenKeys } | undefined;

/**
 * Builds a short-lived token for the DVLA payment flow: a signed JWT,
 * encrypted to DVLA's published encryption key.
 */
export async function createPaymentToken(
  ctx: PaymentTokenContext,
  linkingId: string,
  vehicle: PaymentTokenVehicle,
): Promise<PaymentToken> {
  const keys = getTokenKeys(ctx.logger);

  const [encryptionKey, nonce] = await Promise.all([
    getEncryptionKey(ctx, keys),
    createNonce(ctx.logger, keys, linkingId, vehicle),
  ]);

  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + TOKEN_TTL_SECONDS;

  const signedJwt = await signJwt(ctx.logger, keys, {
    iss: ISSUER,
    aud: AUDIENCE,
    linking_id: linkingId,
    vrm: vehicle.registrationNumber,
    iat,
    exp,
    jti: randomUUID(),
    nonce,
  });

  const token = await new jose.CompactEncrypt(
    new TextEncoder().encode(signedJwt),
  )
    .setProtectedHeader({
      alg: ENCRYPTION_ALG,
      enc: CONTENT_ENCRYPTION,
      cty: "JWT",
      kid: encryptionKey.kid,
    })
    .encrypt(encryptionKey.key);

  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}

/**
 * Uses the KMS keys when their ARNs are configured. Until the keys exist (see
 * the KMS constraints in the spike brief), personal and PR stages fall back to
 * dev keys derived from a seed. Persistent environments (development, staging
 * and production) never do, and nor does a Lambda with no FLEX_ENVIRONMENT, so
 * a missing or misspelt stage fails closed.
 */
function getTokenKeys(logger: Logger): TokenKeys {
  const {
    paymentTokenSigningKey,
    paymentTokenNonceKey,
    FLEX_ENVIRONMENT,
    FLEX_DVLA_PAYMENT_TOKEN_DEV_SEED,
  } = process.env;

  if (paymentTokenSigningKey && paymentTokenNonceKey) {
    return cacheTokenKeys(
      `kms|${paymentTokenSigningKey}|${paymentTokenNonceKey}`,
      () => createKmsKeys(paymentTokenSigningKey, paymentTokenNonceKey),
    );
  }

  if (!FLEX_ENVIRONMENT || isPersistentEnvironment(FLEX_ENVIRONMENT)) {
    logger.error("Payment token KMS keys are not configured");
    throw new createHttpError.InternalServerError();
  }

  const seed = FLEX_DVLA_PAYMENT_TOKEN_DEV_SEED ?? DEFAULT_DEV_SEED;

  return cacheTokenKeys(`dev|${seed}`, () => {
    logger.warn("Payment token KMS keys are not configured, using dev keys");

    return createDevKeys(deriveDevPaymentTokenKeys(seed));
  });
}

function cacheTokenKeys(config: string, create: () => TokenKeys): TokenKeys {
  if (tokenKeysCache?.config !== config) {
    tokenKeysCache = { config, keys: create() };
  }

  return tokenKeysCache.keys;
}

function createKmsKeys(signingKeyArn: string, nonceKeyArn: string): TokenKeys {
  return {
    signingKid: signingKeyArn.split("/").at(-1) ?? signingKeyArn,
    sign: async (signingInput) => {
      const { Signature } = await kmsClient.send(
        new SignCommand({
          KeyId: signingKeyArn,
          Message: signingInput,
          MessageType: "RAW",
          SigningAlgorithm: "ECDSA_SHA_256",
        }),
      );

      if (!Signature) throw new Error("KMS Sign returned no Signature");

      return derToJoseSignature(Signature);
    },
    mac: async (message) => {
      const { Mac } = await kmsClient.send(
        new GenerateMacCommand({
          KeyId: nonceKeyArn,
          Message: message,
          MacAlgorithm: "HMAC_SHA_256",
        }),
      );

      if (!Mac) throw new Error("KMS GenerateMac returned no Mac");

      return Buffer.from(Mac);
    },
  };
}

function createDevKeys({
  signing,
  encryption,
  nonceSecret,
}: DevPaymentTokenKeys): TokenKeys {
  return {
    signingKid: signing.kid,
    sign: (signingInput) =>
      Promise.resolve(
        sign("sha256", signingInput, {
          key: signing.privateKey,
          dsaEncoding: "ieee-p1363",
        }),
      ),
    mac: (message) =>
      Promise.resolve(
        createHmac("sha256", nonceSecret).update(message).digest(),
      ),
    fallbackEncryptionKey: { kid: encryption.kid, key: encryption.publicKey },
  };
}

/**
 * Picks DVLA's encryption key from their JWKS. DVLA list their current key
 * first, so the first matching key is used. With dev keys, a JWKS that can't
 * be fetched or has no encryption key falls back to the dev encryption key.
 */
async function getEncryptionKey(
  { integrations, logger }: PaymentTokenContext,
  { fallbackEncryptionKey }: TokenKeys,
): Promise<EncryptionKey> {
  const useFallback = (
    reason: string,
    details: Record<string, unknown> = {},
  ) => {
    if (!fallbackEncryptionKey) {
      logger.error(reason, details);
      throw new createHttpError.BadGateway();
    }

    logger.warn(`${reason}, using the dev encryption key`, details);

    return fallbackEncryptionKey;
  };

  const result = await integrations.dvlaGetWellKnownJwk({});

  if (!result.ok) {
    return useFallback("Failed to fetch DVLA well-known JWKs", {
      status: result.error.status,
    });
  }

  // RSA keys are ignored, even if DVLA publish one for encryption
  const jwk = result.data.keys.find(isEncryptionKey);

  if (!jwk) {
    return useFallback("DVLA JWKS does not contain a P-256 encryption key");
  }

  const { kty, crv, x, y, kid } = jwk;

  try {
    return {
      kid,
      key: await jose.importJWK({ kty, crv, x, y }, ENCRYPTION_ALG),
    };
  } catch (error) {
    return useFallback("DVLA JWKS encryption key could not be imported", {
      kid,
      error,
    });
  }
}

/**
 * A P-256 key for ECDH-ES+A256KW. `use` and `alg` are both optional in a JWK,
 * so a key with no `use` still counts if its `alg` says it's for encryption.
 * A key with neither could be a signing key, so it's skipped.
 */
function isEncryptionKey(key: Jwk): key is EcJwk {
  if (key.kty !== "EC" || key.crv !== ENCRYPTION_CURVE) return false;

  if (key.use === undefined) return key.alg === ENCRYPTION_ALG;

  return (
    key.use === "enc" && (key.alg === undefined || key.alg === ENCRYPTION_ALG)
  );
}

/**
 * An HMAC of the linking ID, vehicle ID and DVLA's `taxedUntil` date, so it's
 * the same for every request about one vehicle until its tax changes.
 *
 * TODO: kept deliberately simple until DVLA confirm what they need. It repeats
 * for a vehicle with no `taxedUntil` (untaxed or SORN) every time it's paid for.
 */
async function createNonce(
  logger: Logger,
  keys: TokenKeys,
  linkingId: string,
  { vehicleId, taxedUntil }: NonceInputs,
) {
  const message = [
    NONCE_VERSION,
    linkingId,
    vehicleId,
    taxedUntil ?? "none",
  ].join("|");

  try {
    const mac = await keys.mac(Buffer.from(message));

    return mac.toString("base64url");
  } catch (error) {
    logger.error("Failed to generate payment token nonce", { error });
    throw new createHttpError.InternalServerError();
  }
}

/**
 * `jose` cannot sign with a remote key such as KMS, so the JWS is assembled by
 * hand and only the signing input is passed to the key.
 */
async function signJwt(
  logger: Logger,
  keys: TokenKeys,
  claims: jose.JWTPayload,
) {
  const header = { alg: SIGNING_ALG, typ: "JWT", kid: keys.signingKid };
  const signingInput = [header, claims]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");

  try {
    const signature = await keys.sign(Buffer.from(signingInput));

    return `${signingInput}.${signature.toString("base64url")}`;
  } catch (error) {
    logger.error("Failed to sign payment token", { error });
    throw new createHttpError.InternalServerError();
  }
}

/**
 * KMS returns ECDSA signatures DER-encoded (`SEQUENCE { INTEGER r, INTEGER s }`),
 * but JWS needs the fixed-length `r || s` form (RFC 7518 section 3.4).
 */
export function derToJoseSignature(der: Uint8Array): Buffer {
  if (der[0] !== 0x30) throw new Error("Invalid DER signature");

  // P-256 signatures are at most 72 bytes, so the sequence length is one byte
  let offset = 2;

  const readInteger = () => {
    if (der[offset] !== 0x02) throw new Error("Invalid DER signature");

    const length = der[offset + 1] ?? 0;
    const value = der.subarray(offset + 2, offset + 2 + length);
    offset += 2 + length;

    // Drop the leading zero DER adds to keep the integer positive, then pad
    const trimmed = value.subarray(
      Math.max(0, value.length - P256_COORDINATE_LENGTH),
    );

    return Buffer.concat([
      Buffer.alloc(P256_COORDINATE_LENGTH - trimmed.length),
      trimmed,
    ]);
  };

  return Buffer.concat([readInteger(), readInteger()]);
}
