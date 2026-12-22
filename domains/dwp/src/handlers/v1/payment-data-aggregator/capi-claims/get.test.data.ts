import { CAPIClaimsResponse } from "@schemas/payment-data/capi-claims-response";

export function getTestData(): CAPIClaimsResponse {
  return [
    {
      claim_start_date: "4056-12-31",
      claim_end_date: "5482-04-31",
      entitlementStartDate: "1968-07-30",
      periodicity: "monthly",
      benefitType: "PIP",
      claim_status: "GIQApGFdlGTjmxOUyQZ",
      awards: [
        {
          award_start_date: "7170-12-10",
          award_end_date: "3614-10-06",
          award_status: "active",
          award_amount: 0,
          is_joint_claim: true,
          award_Type: "w6mwkcpcBZiBV5M0PTEwCzKn",
          award_totalEntitlementAmount: 0,
          awardComponents: [
            {
              type: "xyz",
              componentRate: "1",
              componentRateType: "xyz",
              componentAwardAmount: 0,
              componentBenefitType: "PIP",
              jointClaimant: {
                id: "xyz",
                type: "joint",
              },
            },
          ],
        },
      ],
    },
  ] as CAPIClaimsResponse;
}
