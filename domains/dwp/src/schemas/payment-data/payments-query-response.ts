import { z } from "zod";

export const Payment = z
  .object({
    benefitShortName: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Short name of the benefit"),

    benefitName: z
      .string()
      .regex(/^[a-zA-Z' ]*$/)
      .describe("Full name of the benefit"),

    deductionAmount: z.string().regex(/^\d*$/).describe(""),

    amount: z.string().regex(/^\d*$/).describe(""),

    awardAmount: z.string().regex(/^\d*$/).describe(""),

    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe(""),

    dueDate: z
      .string()
      .regex(/^\d{4}-(0\d|1[0-2])-([0-2]\d|3[01])$/)
      .describe("The date the payment is due"),

    translatedDueDate: z
      .string()
      .optional()
      .describe("The date the payment is due as a string"),
  })
  .describe("GovUK App DWP - A payment to a recipient");

export const PaymentsQueryResponseSchema = z
  .object({
    data: z.array(Payment).describe("Container for the data"),
  })
  .describe(
    "GovUK App DWP - A get request to fetch the award details details for benefit lines.",
  );

export type PaymentsQueryResponse = z.infer<typeof PaymentsQueryResponseSchema>;
