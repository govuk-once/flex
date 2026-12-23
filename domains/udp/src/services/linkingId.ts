import { createHmac, webcrypto as crypto } from "node:crypto";

import { DecryptCommand, KMSClient } from "@aws-sdk/client-kms";
import { routeContext } from "@domain";
import { JwkSet } from "@schemas/wellKnownJwks";
import createHttpError from "http-errors";
import * as jose from "jose";

type PostRoute = "POST /v1/identity/:service";
const _postCtx = routeContext<PostRoute>;
type PostRouteContext = ReturnType<typeof _postCtx>;

interface DvlaJwtPayload extends jose.JWTPayload {
  linking_id?: string;
  session?: string;
  linking_id_expiry?: string | null;
  correlation_id?: string | null;
}

/** DVLA's spec asks for a small clock skew allowance; 10 seconds is our choice, the spec gives no figure */
const CLOCK_TOLERANCE_SECONDS = 10;

/** DVLA linking tokens live for 60 seconds from iat */
const DVLA_TOKEN_LIFETIME_SECONDS = 60;

/** jose errors carry the decrypted payload, which must not be logged */
function toLoggableJoseError(error: unknown) {
  if (error instanceof jose.errors.JWTClaimValidationFailed) {
    const { name, code, message, claim, reason } = error;
    return { name, code, message, claim, reason };
  }
  if (error instanceof jose.errors.JOSEError) {
    const { name, code, message } = error;
    return { name, code, message };
  }
  if (error instanceof Error) {
    const { name, message } = error;
    return { name, message };
  }
  return { message: "Unknown error" };
}

/** Upper bound on a link's lifetime, whatever DVLA sends. Re-linking refreshes it */
const MAX_LINK_LIFETIME_SECONDS = 365 * 24 * 60 * 60;

/** ISO 8601 date-time with an explicit timezone, e.g. 2025-03-27T10:30:00Z */
const ISO_8601_DATE_TIME =
  /^(?<dateTime>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|[+-](?<offsetHour>\d{2}):(?<offsetMinute>\d{2}))$/;

export type LinkingIdExpiry =
  | { status: "missing" }
  | { status: "valid"; expiresAt: number }
  | { status: "capped"; expiresAt: number }
  | { status: "malformed" }
  | { status: "expired" };

/** Parses DVLA's `linking_id_expiry`, accepting only an ISO 8601 date-time with a timezone */
export function parseLinkingIdExpiry(
  linkingIdExpiry: unknown,
): LinkingIdExpiry {
  // DVLA may send null rather than omit the claim, as it does for correlation_id
  if (linkingIdExpiry === undefined || linkingIdExpiry === null) {
    return { status: "missing" };
  }
  if (typeof linkingIdExpiry !== "string") return { status: "malformed" };

  const groups = ISO_8601_DATE_TIME.exec(linkingIdExpiry)?.groups;
  const dateTime = groups?.["dateTime"];
  if (!dateTime) return { status: "malformed" };

  const { offsetHour = "00", offsetMinute = "00" } = groups;
  if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) {
    return { status: "malformed" };
  }

  // Date.parse rolls impossible dates over (2026-02-30 becomes 2 March), so check the fields survive a round trip
  const asUtc = new Date(`${dateTime}Z`);
  if (
    Number.isNaN(asUtc.getTime()) ||
    asUtc.toISOString().slice(0, 19) !== dateTime
  ) {
    return { status: "malformed" };
  }

  const expiresAtMs = Date.parse(linkingIdExpiry);
  if (expiresAtMs <= Date.now()) return { status: "expired" };

  const expiresAt = Math.floor(expiresAtMs / 1000);
  const maxExpiresAt =
    Math.floor(Date.now() / 1000) + MAX_LINK_LIFETIME_SECONDS;

  if (expiresAt > maxExpiresAt) {
    return { status: "capped", expiresAt: maxExpiresAt };
  }
  return { status: "valid", expiresAt };
}

const kmsClient = new KMSClient({
  region: process.env.AWS_REGION,
});

async function decryptContentEncryptionKey(
  encryptedKey: Buffer,
  keyArns: readonly string[],
) {
  let lastError: unknown;

  // Two keys are listed when rotation is in progress. KMS will still reject the wrong key
  // so we catch throws and continue until success or we've tried all the keys
  for (const keyArn of keyArns) {
    try {
      const { Plaintext } = await kmsClient.send(
        new DecryptCommand({
          KeyId: keyArn,
          CiphertextBlob: encryptedKey,
          EncryptionAlgorithm: "RSAES_OAEP_SHA_1",
        }),
      );

      return Plaintext;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

async function decryptJweToken(
  jweToken: string,
  ctx: PostRouteContext,
): Promise<string> {
  try {
    const parts = jweToken.split(".");
    if (parts.length !== 5) {
      throw new createHttpError.BadRequest(
        "Invalid token format. Expected a 5-part JWE compact serialization.",
      );
    }

    const [protectedHeaderB64, encryptedCekB64, ivB64, ciphertextB64, tagB64] =
      parts;

    if (
      !protectedHeaderB64 ||
      !encryptedCekB64 ||
      !ivB64 ||
      !ciphertextB64 ||
      !tagB64
    ) {
      throw new createHttpError.BadRequest(
        "Invalid JWE structure: Missing essential token blocks.",
      );
    }

    /**
     * NOTE: We manually split and decrypt the JWE here instead of using `jose.compactDecrypt`
     * because standard libraries do not natively support passing an asymmetric AWS KMS client
     * for the initial Content Encryption Key (CEK) decryption.
     */
    ctx.logger.info("Extracting and decrypting JWE CEK via AWS KMS...");

    const rawDecryptedCek = await decryptContentEncryptionKey(
      Buffer.from(encryptedCekB64, "base64url"),
      ctx.resources.thirdPartyEncryptionKeyArns
        .split(",")
        .map((keyArn) => keyArn.trim())
        .filter(Boolean),
    );

    if (!rawDecryptedCek) {
      ctx.logger.error(
        "KMS Decrypt returned an empty Plaintext CEK payload unexpectedly.",
      );
      throw new createHttpError.InternalServerError(
        "Secure decryption failed internally",
      );
    }

    const aesKey = await crypto.subtle.importKey(
      "raw",
      Buffer.from(rawDecryptedCek),
      { name: "AES-GCM", length: 256 },
      true,
      ["decrypt"],
    );

    /** Prepare the JWE payloads for native Web Crypto AES-GCM decryption */
    const iv = Buffer.from(ivB64, "base64url");
    const ciphertext = Buffer.from(ciphertextB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");

    /** In Web Crypto API, the authentication tag must be appended to the end of the ciphertext buffer */
    const encryptedDataWithTag = Buffer.concat([ciphertext, tag]);

    /** In the JWE specification, the ASCII representation of the base64url protected header acts as the AAD */
    const additionalAuthenticatedData = Buffer.from(
      protectedHeaderB64,
      "ascii",
    );

    ctx.logger.info(
      "Decrypting internal JWE payload via native AES-256-GCM...",
    );

    /** Perform the raw symmetric data decryption */
    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv,
        additionalData: additionalAuthenticatedData,
        tagLength: 128,
      },
      aesKey,
      encryptedDataWithTag,
    );

    return new TextDecoder().decode(decryptedBuffer);
  } catch (error) {
    if (createHttpError.isHttpError(error)) throw error;

    ctx.logger.error("Failed to decrypt JWE wrapper layer", { error });
    throw new createHttpError.BadRequest("Invalid encrypted token payload");
  }
}

async function verifyJwtAndExtractPayload(
  signedJwt: string,
  jwkSet: JwkSet,
  ctx: PostRouteContext,
): Promise<DvlaJwtPayload | null> {
  try {
    const JWKS = jose.createLocalJWKSet(jwkSet);

    const { payload } = await jose.jwtVerify<DvlaJwtPayload>(signedJwt, JWKS, {
      currentDate: new Date(),
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      issuer: ctx.resources.dvlaJwtIssuer,
      algorithms: ["PS256"],
      requiredClaims: ["exp", "iat"],
      maxTokenAge: DVLA_TOKEN_LIFETIME_SECONDS,
    });

    return payload;
  } catch (error) {
    ctx.logger.error("Failed to verify internal JWT signature", {
      error: toLoggableJoseError(error),
    });
    return null;
  }
}

function verifySessionHash(
  sessionHash: string,
  accessToken: string,
  dvlaCorrelationId: string | null | undefined,
  ctx: PostRouteContext,
): void {
  //eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const payloadBase64Url = accessToken.split(".")[1]!;
  const payloadBase64 = payloadBase64Url
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(
      payloadBase64Url.length + ((4 - (payloadBase64Url.length % 4)) % 4),
      "=",
    );

  const accessTokenPayload = JSON.parse(
    Buffer.from(payloadBase64, "base64").toString(),
  ) as Record<string, string>;
  const sub = accessTokenPayload["sub"] as string;

  const calculatedHash = createHmac("sha256", ctx.resources.sessionHashKey)
    .update(sub)
    .digest("hex");

  if (sessionHash !== calculatedHash) {
    ctx.logger.error("Session hash did not match", { dvlaCorrelationId });
    throw new createHttpError.Unauthorized();
  }
}

export async function extractServiceId(
  service: string,
  linkingToken: string,
  accessToken: string,
  ctx: PostRouteContext,
): Promise<{ serviceId: string; expiresAt?: number } | null> {
  if (service.toLowerCase() !== "dvla") throw new createHttpError.Forbidden();

  const decryptedSignedJwt = await decryptJweToken(linkingToken, ctx);

  ctx.logger.info("Fetching JWKS from DVLA integration...");
  const result = await ctx.integrations.dvlaGetWellKnownJwk({});

  if (!result.ok) {
    ctx.logger.error("Failed to fetch DVLA well-known JWKs", {
      error: result.error,
    });
    throw new createHttpError.BadGateway();
  }

  const payload = await verifyJwtAndExtractPayload(
    decryptedSignedJwt,
    result.data,
    ctx,
  );

  if (!payload) return null;

  const dvlaCorrelationId = payload.correlation_id;

  // session is required: it binds the DVLA token to the signed-in user
  if (!payload.linking_id || !payload.session) {
    ctx.logger.error("DVLA linking token is missing required claims", {
      dvlaCorrelationId,
      missingLinkingId: !payload.linking_id,
      missingSession: !payload.session,
    });
    return null;
  }

  verifySessionHash(payload.session, accessToken, dvlaCorrelationId, ctx);
  ctx.logger.info("DVLA linking token verified", { dvlaCorrelationId });

  const expiry = parseLinkingIdExpiry(payload.linking_id_expiry);

  // Never log the claim's value: DVLA's spec says not to log the token's contents
  if (expiry.status === "malformed" || expiry.status === "expired") {
    ctx.logger.error("DVLA linking_id_expiry is unusable", {
      dvlaCorrelationId,
      reason: expiry.status,
    });
    return null;
  }
  if (expiry.status === "missing") {
    ctx.logger.info(
      "DVLA linking token has no linking_id_expiry, so the default link expiry applies",
      { dvlaCorrelationId },
    );
    return { serviceId: payload.linking_id };
  }
  if (expiry.status === "capped") {
    ctx.logger.warn(
      "DVLA linking_id_expiry is more than a year away, so it has been capped at a year",
      { dvlaCorrelationId },
    );
  }
  return { serviceId: payload.linking_id, expiresAt: expiry.expiresAt };
}
