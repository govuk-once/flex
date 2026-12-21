import { describe, expect, it, vi } from "vitest";

import { toExpiresAt } from "./linkingId";

const FIXED_NOW = "2026-01-01T00:00:00Z";

describe("toExpiresAt", () => {
  it.beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(FIXED_NOW));

    return () => {
      vi.useRealTimers();
    };
  });

  it("returns the expiry in epoch seconds for a future ISO 8601 date-time", () => {
    expect(toExpiresAt("2026-03-27T10:30:00Z")).toBe(
      Date.UTC(2026, 2, 27, 10, 30) / 1000,
    );
  });

  it("respects a timezone offset", () => {
    expect(toExpiresAt("2026-03-27T11:30:00+01:00")).toBe(
      Date.UTC(2026, 2, 27, 10, 30) / 1000,
    );
  });

  it("rounds fractional seconds down", () => {
    expect(toExpiresAt("2026-03-27T10:30:00.999Z")).toBe(
      Date.UTC(2026, 2, 27, 10, 30) / 1000,
    );
  });

  it("returns undefined when the claim is missing", () => {
    expect(toExpiresAt(undefined)).toBeUndefined();
  });

  it("returns undefined when the expiry is in the past", () => {
    expect(toExpiresAt("2025-12-31T23:59:59Z")).toBeUndefined();
  });

  it("returns undefined when the expiry is now", () => {
    expect(toExpiresAt(FIXED_NOW)).toBeUndefined();
  });

  it("returns undefined when the claim is not a valid date-time", () => {
    expect(toExpiresAt("not-a-date")).toBeUndefined();
  });

  it("returns undefined when the claim is not a string", () => {
    expect(toExpiresAt(1774607400)).toBeUndefined();
    expect(toExpiresAt(null)).toBeUndefined();
  });
});
