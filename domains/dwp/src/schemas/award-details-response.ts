import { z } from "zod";

export const BenefitPayment = z
  .object({
    benefitShortName: z.string().describe("Benefit short name"),
    benefitName: z.string().describe("Benefit name"),
    amount: z.number().describe("Amount"),
    benefitCode: z.number().describe("Benefit code"),
  })
  .describe("GovUK App DWP - an individual payment instance");

export const AmeDetails = z
  .object({
    status: z.string().describe("Status"),
    statusCode: z.number().describe("Status code"),
    statusDescription: z.string().describe("Status description"),
    amountsPerBenefitCode: z.array(BenefitPayment),
    issueDate: z.string().describe("Issue date"),
    dueDate: z.string().describe("Due date"),
    netAmount: z.number().describe("Net amount"),
    deductionValue: z.number().describe("Deduction value"),
    amount: z.number().describe("Amount"),
    benefitCodes: z.array(z.number()),
    translatedDueDate: z.string().describe("Translated due date"),
  })
  .describe("GovUK App DWP - AmeLastIssued component of AwardDetailsResponse");

export const SasAwardAmount = z
  .object({
    name: z.string(),
    amount: z.number(),
    rate: z.string(),
    startDate: z.string(),
    endDate: z.string().optional(),
  })
  .describe("GovUK App DWP - a Sas award amount");

export const SasAwardDetails = z
  .object({
    award_name: z.string(),
    award_start_date: z.string(),
    payment_frequency: z.number().optional(),
    award_amount_breakdown: z.array(SasAwardAmount),
    deduction_amount_breakdown: z.object().optional(),
    award_end_date: z.string().optional(),
    award_type: z.string().optional(),
    award_amount: z.number().optional(),
    deduction_amount: z.number().optional(),
  })
  .describe("GovUK App DWP - details of a Sas award");

export const SasAwards = z
  .object({
    AA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    DLA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    ESA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    PIP: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    SP: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    IS: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    JSA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    PC: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    IB: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    SDA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
    CA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: z.optional(SasAwardDetails),
      message: z.string().optional(),
    }),
  })
  .describe(
    "GovUK App DWP - SasAwardDetails component of AwardDetailsResponse",
  );

export const AwardDetails = z.object({
  ame_last_issued: z.object({
    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    statusCode: z
      .string()
      .min(3)
      .regex(/^\d{3}$/)
      .describe("Status code"),

    data: z.array(AmeDetails),
  }),
  ame_upcoming: z.object({
    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    statusCode: z
      .string()
      .min(3)
      .regex(/^\d{3}$/)
      .describe("Status code"),

    data: z.array(AmeDetails),
  }),
  sas_award_details: z.object({
    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    statusCode: z
      .string()
      .min(3)
      .regex(/^\d{3}$/)
      .describe("Status code"),

    data: z.array(SasAwards),
  }),
});

export const AwardDetailsResponseSchema = z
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

      data: AwardDetails,
    }),
  })
  .describe(
    "GovUK App DWP - A get request to fetch the award details details for benefit lines.",
  );

export type AwardDetailsResponse = z.infer<typeof AwardDetailsResponseSchema>;
