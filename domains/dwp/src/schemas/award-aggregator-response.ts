import { z } from "zod";

export const ClaimItem = z
  .object({
    claimStatus: z
      .string()
      .min(1)
      .regex(/^[a-zA-Z]*$/)
      .describe("Claim status"),

    startDate: z
      .string()
      .regex(/^\d{4}-(0\d|1[0-2])-([0-2]\d|3[01])$/)
      .describe("Start date of the claim"),

    endDate: z
      .string()
      .regex(/^\d{4}-(0\d|1[0-2])-([0-2]\d|3[01])$/)
      .describe("End date of the claim"),
  })
  .describe("GovUK App DWP - claim item details");

export const ClaimsDataSchema = z
  .object({
    claimType: z
      .string()
      .min(1)
      .regex(/^[a-zA-Z ]*$/)
      .describe("Claim type"),

    claims: z
      .array(ClaimItem)
      .optional()
      .describe(
        "Container for a claims type and its collection of associated claims",
      ),
  })
  .describe("GovUK App DWP - collection of claims for a claim type");

export const AwardAggregatorResponseSchema = z
  .object({
    awardAggregatorResponse: z.object({
      statusCode: z
        .string()
        .min(3)
        .regex(/^[0-9]{3}$/)
        .describe("Status code"),

      status: z
        .string()
        .regex(/^[a-zA-Z]*$/)
        .describe("Status text"),

      data: z
        .array(ClaimsDataSchema)
        .describe("Collection of claims types and their associated claims"),
    }),
  })
  .describe("GovUK App DWP - A get request to fetch Citizen's active awards.");

export type AwardAggregatorResponse = z.infer<
  typeof AwardAggregatorResponseSchema
>;
