import { ResidencyResponse } from "@schemas/residency-response";

export function getTestData(): ResidencyResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      address_line1: "53 Alexandra Hill",
      address_line2: "Cyncoed",
      post_town: "Cardiff",
      postcode: "CF23 8ST",
    },
  };
}
