import { it, userId } from "@flex/testing";
import { BankValidationRequest } from "@schemas/payment-data/bank-validation-post";
import { describe, expect } from "vitest";

import { handler } from "./post";

describe("POST /v1/payment-data-aggregator/bank-validation", () => {
  const endpoint = "/payment-data-aggregator/bank-validation";

  it("returns 200", async ({ sdk }) => {
    const requestBody: BankValidationRequest = {
      accountNumber: "1234567890",
      rollNumber: "1234567890",
      sortCode: "00-00-00",
    };
    const result = await handler(
      sdk.event.post(endpoint, { auth: userId, body: requestBody }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(200);
  });
});
