import { CAPIClaimsResponse } from "@schemas/capi-claims-response";

export function getTestData(): CAPIClaimsResponse {
  return {
    awardDetailsResponse: {
      statusCode: "200",
      status: "success",
      data: [
        {
          claim_start_date: "4056-12-31",
          claim_end_date: "5482-04-31",
          entitlementStartDate: "1968-07-30",
          periodicity:
            "g30tQr8yJe9ce2kq8D1D58wa6HSdNfHg8mQ9GtbgSLdJUd09Xfl9o9ivkDEE8G3sPaRQWomMKzgXiUBFlUF0Mhi5uWbVwXdlcUGw", // pragma: allowlist secret
          benefitType:
            "rEFUAEwXPoFwnHmIKEUDkiClKyDXWSvkzlQZfSRzjuxMOxvIFaYqujddQqhtJlmWDHTvXJPLDVGnxwXB", // pragma: allowlist secret
          claim_status: "GIQApGFdlGTjmxOUyQZ",
          awards: [
            {
              award_start_date: "7170-12-10",
              award_end_date: "3614-10-06",
              award_status:
                "uMeaouKhp0RDerne00to8FA0BAPvVZkZsv2o4nlDwYu1Bl6HgFRNkjKqXdbH0vV7q81u3TmXNXG", // pragma: allowlist secret
              award_amount: 0,
              is_joint_claim: true,
              award_Type: "w6mwkcpcBZiBV5M0PTEwCzKn",
              award_totalEntitlementAmount: 0,
              awardComponents: [
                {
                  type: "tNF8WFnjjIebQEnxAZS66UNXhvfgImQSuGZI9Qu378D6OXrWCagXyvrxMTPpxymKbYU8QmcB", // pragma: allowlist secret
                  componentRate: "wmUGbyzmloWcFxBkQnDMpPOSp",
                  componentRateType:
                    "MPss1VttX2ezSfxv4tUgcAEX9ffLcXMK6cq90e0fB2qypWGq2omCh2BrtSAfaCHMRrwicp", // pragma: allowlist secret
                  componentAwardAmount: 0,
                  componentBenefitType:
                    "cNT7jFcgB27tI0F0aDTHnphw6kvy1ogdxxqLGgh0HB", // pragma: allowlist secret
                  jointClaimant: {
                    id: "dGacU4dj8hhGLE6QKCgMg90D9OkSOoEZsGtpUlDcj0FSoo", // pragma: allowlist secret
                    type: "LQsuSKBzk42YeiDzT0yRXim4fYXMUn2YGwj42R4281MSbmaxRIzCcGqjavxDhT8WJ8KjeevUtn6o7nNhN", // pragma: allowlist secret
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  };
}
