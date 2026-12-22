import { route } from "@domain";
import { status } from "http-status";

import { getTestData } from "../get.test.data";

const endpoint = "GET /v1/payment-data-aggregator/payments-query/:scenario";

// eslint-disable-next-line @typescript-eslint/require-await
export const handler = route(endpoint, async ({ auth, pathParams, logger }) => {
  logger.info(
    `payments-query GET called for user ${auth.userId} and scenario ${pathParams.scenario}`,
  );
  const responseData = getTestData(pathParams.scenario);
  return { status: status.OK, data: responseData };
});
