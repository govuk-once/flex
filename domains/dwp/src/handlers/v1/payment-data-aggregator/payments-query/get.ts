import { route } from "@domain";
import { status } from "http-status";

import { getTestData } from "./get.test.data";

const endpoint = "GET /v1/payment-data-aggregator/payments-query";

// eslint-disable-next-line @typescript-eslint/require-await
export const handler = route(endpoint, async ({ auth, logger }) => {
  logger.info(`payments-query GET called for user ${auth.userId}`);
  const responseData = getTestData("");
  return { status: status.OK, data: responseData };
});
