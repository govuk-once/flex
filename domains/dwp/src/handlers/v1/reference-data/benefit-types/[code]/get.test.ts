import { it, userId } from "@flex/testing";
import { BenefitType } from "@schemas/reference-data/benefit-type";
import { status } from "http-status";
import { describe, expect } from "vitest";

import { handler } from "./get";

describe("GET /v1/reference-data/benefit-types/:code", () => {
  const endpoint = "/reference-data/benefit-types/:code";

  it("returns OK with one matching detail", async ({ sdk }) => {
    const testCode: string = "AA";
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, params: { code: testCode } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(status.OK);
    expect(result.body).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const resultData: BenefitType = JSON.parse(result.body);
    expect(resultData.code).toEqual(testCode);
  });

  it("returns OK with one matching detail (case-insensitive)", async ({
    sdk,
  }) => {
    const testCode: string = "aa";
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, params: { code: testCode } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(status.OK);
    expect(result.body).toBeDefined();
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const resultData: BenefitType = JSON.parse(result.body);
    expect(resultData.code.toUpperCase()).toEqual(testCode.toUpperCase());
  });

  it("returns BAD_REQUEST when no code match is made", async ({ sdk }) => {
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, params: { code: "XYZ" } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(status.BAD_REQUEST);
  });

  it("returns INTERNAL_SERVER_ERROR when no code is specified", async ({
    sdk,
  }) => {
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, params: {} }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(status.INTERNAL_SERVER_ERROR);
  });
});
