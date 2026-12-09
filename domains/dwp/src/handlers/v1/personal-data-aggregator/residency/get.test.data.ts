import { ResidencyResponse } from "@schemas/personal-data/residency-response";

export function getTestData(): ResidencyResponse {
  return {
    data: {
      address_line1: "53 Alexandra Hill",
      address_line2: "Cyncoed",
      post_town: "Cardiff",
      postcode: "CF23 8ST",
    },
  };
}
