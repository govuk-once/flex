import { describe, expect, it } from "vitest";

import { deriveDevPaymentTokenKeys } from "./payment-token-dev-keys";

const exportPublicKeys = (seed?: string) => {
  const { signing, encryption, nonceSecret } = deriveDevPaymentTokenKeys(seed);

  return {
    signing: signing.publicKey.export({ format: "jwk" }),
    encryption: encryption.publicKey.export({ format: "jwk" }),
    nonceSecret: nonceSecret.toString("hex"),
  };
};

describe("deriveDevPaymentTokenKeys", () => {
  it("derives the same keys from the same seed", () => {
    expect(exportPublicKeys()).toStrictEqual(exportPublicKeys());
  });

  it("derives different keys from a different seed", () => {
    const defaults = exportPublicKeys();
    const other = exportPublicKeys("another-seed");

    expect(other.signing).not.toStrictEqual(defaults.signing);
    expect(other.encryption).not.toStrictEqual(defaults.encryption);
    expect(other.nonceSecret).not.toBe(defaults.nonceSecret);
  });

  it("derives separate signing and encryption keys", () => {
    const { signing, encryption } = exportPublicKeys();

    expect(signing).not.toStrictEqual(encryption);
  });
});
