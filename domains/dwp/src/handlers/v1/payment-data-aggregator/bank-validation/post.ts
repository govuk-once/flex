import { route } from "@domain";
import { status } from "http-status";

const endpoint = "POST /v1/payment-data-aggregator/bank-validation";

// eslint-disable-next-line @typescript-eslint/require-await
export const handler = route(endpoint, async ({ auth, logger }) => {
  logger.info("bank-validation POST called for user ", auth.userId);

  return { status: status.OK };
});
