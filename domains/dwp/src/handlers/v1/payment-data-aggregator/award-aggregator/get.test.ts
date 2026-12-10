import { it, userId } from "@flex/testing";
import { describe, expect } from "vitest";

import { handler } from "./get";

describe("GET /v1/payment-data-aggregator/award-aggregator", () => {
  const endpoint = "/payment-data-aggregator/award-aggregator";

  it("returns 200 with collection of details", async ({ sdk }) => {
    const result = await handler(
      sdk.event.get(endpoint, { auth: userId }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toBeDefined();
  });
});
