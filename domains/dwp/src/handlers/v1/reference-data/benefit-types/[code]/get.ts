import { route } from "@domain";
import { BenefitType } from "@schemas/reference-data/benefit-type";
import { status } from "http-status";

import { getTestData } from "../get.test.data";

const endpoint = "GET /v1/reference-data/benefit-types/:code";

// eslint-disable-next-line @typescript-eslint/require-await
export const handler = route(endpoint, async ({ auth, pathParams, logger }) => {
  logger.info(
    `benefit-types GET called for user ${auth.userId} with code ${pathParams.code}`,
  );

  const responseData = getTestData();
  const response: BenefitType[] = responseData.filter(
    (item) => item.code.toUpperCase() === pathParams.code.toUpperCase(),
  );

  if (response.length > 0) {
    const resultData: BenefitType = response[0] as BenefitType;
    return { status: status.OK, data: resultData };
  }

  logger.error("Missing or unknown code");
  return { status: status.BAD_REQUEST };
});
