import { describe, expect, it, vi } from "vitest";

import { parseLinkingIdExpiry } from "./linkingId";

const FIXED_NOW = "2026-01-01T00:00:00Z";
const FIXED_NOW_MS = Date.parse(FIXED_NOW);
const FIXED_NOW_S = FIXED_NOW_MS / 1000;
const ONE_YEAR_S = 365 * 24 * 60 * 60;

describe("parseLinkingIdExpiry", () => {
  it.beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(FIXED_NOW));

    return () => {
      vi.useRealTimers();
    };
  });

  it("returns valid with epoch seconds for a future ISO 8601 date-time with Z timezone", () => {
    const result = parseLinkingIdExpiry("2026-03-27T10:30:00Z");
    expect(result).toEqual({
      status: "valid",
      expiresAt: Date.UTC(2026, 2, 27, 10, 30) / 1000,
    });
  });

  it("returns valid for a future ISO 8601 date-time with a +01:00 offset", () => {
    const result = parseLinkingIdExpiry("2026-03-27T11:30:00+01:00");
    expect(result).toEqual({
      status: "valid",
      expiresAt: Date.UTC(2026, 2, 27, 10, 30) / 1000,
    });
  });

  it("rounds fractional seconds down to epoch seconds", () => {
    const result = parseLinkingIdExpiry("2026-03-27T10:30:00.999Z");
    expect(result).toEqual({
      status: "valid",
      expiresAt: Date.UTC(2026, 2, 27, 10, 30) / 1000,
    });
  });

  it("returns missing when the claim is undefined", () => {
    expect(parseLinkingIdExpiry(undefined)).toEqual({ status: "missing" });
  });

  it("returns missing when the claim is null", () => {
    expect(parseLinkingIdExpiry(null)).toEqual({ status: "missing" });
  });

  it("returns malformed when the claim is a number", () => {
    expect(parseLinkingIdExpiry(1774607400)).toEqual({ status: "malformed" });
  });

  it("returns malformed for a date-only string (no time component)", () => {
    expect(parseLinkingIdExpiry("2026-03-27")).toEqual({ status: "malformed" });
  });

  it("returns malformed for a date-time with no timezone", () => {
    expect(parseLinkingIdExpiry("2026-03-27T10:30:00")).toEqual({
      status: "malformed",
    });
  });

  it("returns malformed for a non-ISO string", () => {
    expect(parseLinkingIdExpiry("March 27 2026")).toEqual({
      status: "malformed",
    });
  });

  it("returns malformed for an invalid calendar date (Feb 30)", () => {
    expect(parseLinkingIdExpiry("2026-02-30T00:00:00Z")).toEqual({
      status: "malformed",
    });
  });

  it("returns malformed for an invalid calendar month (month 13)", () => {
    expect(parseLinkingIdExpiry("2026-13-01T00:00:00Z")).toEqual({
      status: "malformed",
    });
  });

  it("returns malformed for an invalid time (hour 24)", () => {
    expect(parseLinkingIdExpiry("2026-03-27T24:00:00Z")).toEqual({
      status: "malformed",
    });
  });

  it("returns malformed for a timezone offset with hours > 23", () => {
    expect(parseLinkingIdExpiry("2026-03-27T10:30:00+25:00")).toEqual({
      status: "malformed",
    });
  });

  it("returns expired for a past date-time", () => {
    expect(parseLinkingIdExpiry("2025-12-31T23:59:59Z")).toEqual({
      status: "expired",
    });
  });

  it("returns expired when the expiry is exactly now", () => {
    expect(parseLinkingIdExpiry(FIXED_NOW)).toEqual({ status: "expired" });
  });

  it("returns valid for exactly one year from now", () => {
    const exactlyOneYear = new Date(
      FIXED_NOW_MS + ONE_YEAR_S * 1000,
    ).toISOString();
    const result = parseLinkingIdExpiry(exactlyOneYear);
    expect(result).toEqual({
      status: "valid",
      expiresAt: FIXED_NOW_S + ONE_YEAR_S,
    });
  });

  it("returns capped when the expiry is more than one year away (now + 1 year + 1 second)", () => {
    const tooFar = new Date(
      FIXED_NOW_MS + (ONE_YEAR_S + 1) * 1000,
    ).toISOString();
    const result = parseLinkingIdExpiry(tooFar);
    expect(result).toEqual({
      status: "capped",
      expiresAt: FIXED_NOW_S + ONE_YEAR_S,
    });
  });

  it("returns capped for a far-future date (9999-12-31T23:59:59Z)", () => {
    const result = parseLinkingIdExpiry("9999-12-31T23:59:59Z");
    expect(result).toEqual({
      status: "capped",
      expiresAt: FIXED_NOW_S + ONE_YEAR_S,
    });
  });
});
