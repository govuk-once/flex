import { AwardAggregatorResponse } from "@schemas/payment-data/award-aggregator-response";

export function getTestData(): AwardAggregatorResponse {
  return {
    data: [
      {
        claimType: "income support",
        claims: [
          {
            claimStatus: "closed",
            startDate: "2022-01-01",
            endDate: "2023-12-31",
          },
          {
            claimStatus: "active",
            startDate: "2024-01-01",
            endDate: "2027-03-03",
          },
        ],
      },
      {
        claimType: "illness",
        claims: [
          {
            claimStatus: "active",
            startDate: "2020-01-01",
            endDate: "2030-06-06",
          },
        ],
      },
    ],
  };
}
