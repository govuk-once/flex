import { z } from "zod";

export const BenefitPayment = z
  .object({
    benefitShortName: z.string().describe("Benefit short name"),
    benefitName: z.string().describe("Benefit name"),
    amount: z.number().describe("Amount"),
    benefitCode: z.number().describe("Benefit code"),
  })
  .describe("");

export const AmeLastIssued = z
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

export const AmeUpcoming = z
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
  .describe("GovUK App DWP - AmeUpcoming component of AwardDetailsResponse");

export const SasAwardAmount = z.object({
  name: z.string(),
  amount: z.number(),
  rate: z.string(),
  startDate: z.string(),
  endDate: z.string().optional(),
});

export const SasAwardDetails = z.object({
  award_name: z.string(),
  award_start_date: z.string(),
  payment_frequency: z.number().optional(),
  award_amount_breakdown: z.array(SasAwardAmount),
  deduction_amount_breakdown: z.object().optional(),
  award_end_date: z.string().optional(),
  award_type: z.string().optional(),
  award_amount: z.number().optional(),
  deduction_amount: z.number().optional(),
});

export const SasAwards = z
  .object({
    AA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: SasAwardDetails,
    }),
    DLA: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: SasAwardDetails,
    }),
    ESA: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    PIP: z.object({
      statusCode: z.number(),
      status: z.string(),
      data: SasAwardDetails,
    }),
    SP: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    IS: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    JSA: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    PC: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    IB: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    SDA: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
    }),
    CA: z.object({
      statusCode: z.number(),
      status: z.string(),
      message: z.string(),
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
      .regex(/^[0-9]{3}$/)
      .describe("Status code"),

    data: z.array(AmeLastIssued),
  }),
  ame_upcoming: z.object({
    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    statusCode: z
      .string()
      .min(3)
      .regex(/^[0-9]{3}$/)
      .describe("Status code"),

    data: z.array(AmeUpcoming),
  }),
  sas_award_details: z.object({
    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    statusCode: z
      .string()
      .min(3)
      .regex(/^[0-9]{3}$/)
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
        .regex(/^[0-9]{3}$/)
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
