import { it, userId } from "@flex/testing";
import { describe, expect } from "vitest";

import { handler } from "./get";
import { getTestData } from "./get.test.data";

describe("GET /v1/payment-data-aggregator/payments-query", () => {
  const endpoint = "/payment-data-aggregator/payments-query";
  const compare = getTestData(undefined);

  it("returns 200 with collection of details", async ({ sdk }) => {
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);
    expect(result.body).toBeDefined();
    expect(JSON.parse(result.body)).toEqual(compare);
  });
});
