import { z } from "zod";

export const CAPIAwardComponent = z
  .object({
    type: z.string(),
    componentRate: z.string(),
    componentRateType: z.string(),
    componentAwardAmount: z.number(),
    componentBenefitType: z.string(),
    jointClaimant: z.object({
      id: z.string(),
      type: z.string(),
    }),
  })
  .describe("GovUK App DWP - A component of the award");

export const CAPIAward = z
  .object({
    award_start_date: z.string(),
    award_end_date: z.string(),
    award_status: z.string(),
    award_amount: z.number(),
    is_joint_claim: z.boolean(),
    award_Type: z.string(),
    award_totalEntitlementAmount: z.number(),
    awardComponents: z.array(CAPIAwardComponent),
  })
  .describe("GovUK App DWP - Details of the claim award");

export const CAPIClaimDetails = z
  .object({
    claim_start_date: z.string(),
    claim_end_date: z.string(),
    entitlementStartDate: z.string(),
    periodicity: z.string(),
    benefitType: z.string(),
    claim_status: z.string(),
    awards: z.array(CAPIAward),
  })
  .describe("GovUK App DWP - details of a CAPI Claim");

export const CAPIClaimsResponseSchema = z
  .object({
    awardDetailsResponse: z.object({
      statusCode: z
        .string()
        .min(3)
        .regex(/^\d{3}$/)
        .describe("Status code"),

      status: z
        .string()
        .regex(/^[a-zA-Z]*$/)
        .describe("Status text"),

      data: z.array(CAPIClaimDetails),
    }),
  })
  .describe(
    "GovUK App DWP - A get request to fetch the CAPI claims details for benefit lines.",
  );

export type CAPIClaimsResponse = z.infer<typeof CAPIClaimsResponseSchema>;
