import { it, userId } from "@flex/testing";
import { describe, expect } from "vitest";

import { getTestData } from "../get.test.data";
import { handler } from "./get";

describe("GET /v1/reference-data/benefit-types", () => {
  const endpoint = "/reference-data/benefit-types";

  it("returns 200 with collection of details for default/no scenario", async ({
    sdk,
  }) => {
    const compare = getTestData(undefined);
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId, params: { scenario: "" } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);
    expect(result.body).toBeDefined();
    expect(JSON.parse(result.body)).toEqual(compare);
  });

  const cases = [
    { scenario: "SCENARIO-1" },
    { scenario: "SCENARIO-2" },
    { scenario: "SCENARIO-3" },
    { scenario: "SCENARIO-4" },
    { scenario: "SCENARIO-5" },
    { scenario: "SCENARIO-6" },
    { scenario: "SCENARIO-7" },
  ];
  it.for(cases)(
    "returns 200 with collection of details for $scenario",
    async ({ scenario }, { sdk }) => {
      const compare = getTestData(scenario);
      const result = await handler(
        sdk.event.get(endpoint, {
          auth: userId,
          params: { scenario: scenario },
        }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(200);
      expect(result.body).toBeDefined();
      expect(JSON.parse(result.body)).toEqual(compare);
    },
  );
});
