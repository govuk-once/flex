import { describe, expect, it } from "vitest";

import { derToJoseSignature } from "./payment-token";

const der = (...integers: number[][]) => {
  const body = integers.flatMap((bytes) => [0x02, bytes.length, ...bytes]);

  return Uint8Array.from([0x30, body.length, ...body]);
};

describe("derToJoseSignature", () => {
  it("drops the sign-padding byte DER adds to high integers", () => {
    const r = [0x00, 0x80, ...Array<number>(31).fill(0x01)];
    const s = Array<number>(32).fill(0x02);

    const signature = derToJoseSignature(der(r, s));

    expect(signature).toHaveLength(64);
    expect([...signature.subarray(0, 32)]).toStrictEqual(r.slice(1));
    expect([...signature.subarray(32)]).toStrictEqual(s);
  });

  it("left-pads integers DER shortened by dropping leading zeros", () => {
    const r = Array<number>(30).fill(0x03);
    const s = [0x04];

    const signature = derToJoseSignature(der(r, s));

    expect([...signature.subarray(0, 32)]).toStrictEqual([0, 0, ...r]);
    expect([...signature.subarray(32)]).toStrictEqual([
      ...Array<number>(31).fill(0),
      0x04,
    ]);
  });

  it("rejects input that is not a DER sequence of integers", () => {
    expect(() => derToJoseSignature(Uint8Array.from([0x31, 0x00]))).toThrow(
      "Invalid DER signature",
    );
    expect(() =>
      derToJoseSignature(Uint8Array.from([0x30, 0x03, 0x04, 0x01, 0x00])),
    ).toThrow("Invalid DER signature");
  });
});
