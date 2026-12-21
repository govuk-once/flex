import { describe, expect, it, vi } from "vitest";

import { toExpiresAt } from "./linkingId";

const FIXED_NOW_MS = 1_700_000_000_000; // arbitrary fixed epoch in ms
const FIXED_NOW_SECONDS = Math.floor(FIXED_NOW_MS / 1000);

describe("toExpiresAt", () => {
  it.beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIXED_NOW_MS);

    return () => {
      vi.useRealTimers();
    };
  });

  it("returns now + ttl when the claim is a valid positive finite number", () => {
    const ttl = 7776000; // 90 days
    expect(toExpiresAt(ttl)).toBe(FIXED_NOW_SECONDS + ttl);
  });

  it("rounds down to whole seconds when the claim is fractional", () => {
    expect(toExpiresAt(3600.5)).toBe(FIXED_NOW_SECONDS + 3600);
  });

  it("returns undefined when the claim is missing (undefined)", () => {
    expect(toExpiresAt(undefined)).toBeUndefined();
  });

  it("returns undefined when the claim is zero", () => {
    expect(toExpiresAt(0)).toBeUndefined();
  });

  it("returns undefined when the claim is negative", () => {
    expect(toExpiresAt(-3600)).toBeUndefined();
  });

  it("returns undefined when the claim is not a number (string)", () => {
    expect(toExpiresAt("7776000")).toBeUndefined();
  });

  it("returns undefined when the claim is NaN", () => {
    expect(toExpiresAt(NaN)).toBeUndefined();
  });

  it("returns undefined when the claim is Infinity", () => {
    expect(toExpiresAt(Infinity)).toBeUndefined();
  });

  it("returns undefined when the claim is null", () => {
    expect(toExpiresAt(null)).toBeUndefined();
  });
});
