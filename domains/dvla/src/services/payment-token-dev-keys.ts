import {
  createECDH,
  createPrivateKey,
  createPublicKey,
  hkdfSync,
  type KeyObject,
} from "node:crypto";

import * as jose from "jose";

/**
 * Stand-in keys for personal and PR stages while the payment token KMS keys
 * don't exist. Everything is derived from a seed so every Lambda instance (and
 * the decrypt script) agrees on the same keys.
 *
 * The seed is not a secret: tokens made with these keys protect nothing, which
 * is why they're never used in staging or production.
 */
export const DEFAULT_DEV_SEED = "flex-dev-payment-token"; // pragma: allowlist secret

export const DEV_SIGNING_KID = "flex-dev-signing";
export const DEV_ENCRYPTION_KID = "flex-dev-encryption";
export const DEV_ENCRYPTION_ALG = "ECDH-ES+A256KW";

interface DevKeyPair {
  kid: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
}

export interface DevPaymentTokenKeys {
  signing: DevKeyPair;
  encryption: DevKeyPair;
  nonceSecret: Buffer;
}

const derive = (seed: string, label: string) =>
  Buffer.from(hkdfSync("sha256", seed, "flex-dvla-payment-token", label, 32));

function deriveP256KeyPair(seed: string, label: string, kid: string) {
  const d = derive(seed, label);

  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(d);

  // Uncompressed point: 0x04 || x || y
  const point = ecdh.getPublicKey();
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: point.subarray(1, 33).toString("base64url"),
    y: point.subarray(33).toString("base64url"),
  };

  return {
    kid,
    privateKey: createPrivateKey({
      key: { ...jwk, d: d.toString("base64url") },
      format: "jwk",
    }),
    publicKey: createPublicKey({ key: jwk, format: "jwk" }),
  };
}

export function deriveDevPaymentTokenKeys(
  seed = DEFAULT_DEV_SEED,
): DevPaymentTokenKeys {
  return {
    signing: deriveP256KeyPair(seed, "signing", DEV_SIGNING_KID),
    encryption: deriveP256KeyPair(seed, "encryption", DEV_ENCRYPTION_KID),
    nonceSecret: derive(seed, "nonce"),
  };
}

/**
 * Decrypts and verifies a token made with the dev keys, for checking tokens
 * from a personal stage. Fails for tokens encrypted to DVLA's real key.
 */
export async function readDevPaymentToken(
  token: string,
  seed = DEFAULT_DEV_SEED,
) {
  const { signing, encryption } = deriveDevPaymentTokenKeys(seed);

  const { plaintext, protectedHeader: jweHeader } = await jose.compactDecrypt(
    token,
    encryption.privateKey,
  );

  const { payload, protectedHeader: jwsHeader } = await jose.jwtVerify(
    new TextDecoder().decode(plaintext),
    signing.publicKey,
  );

  return { jweHeader, jwsHeader, payload };
}
