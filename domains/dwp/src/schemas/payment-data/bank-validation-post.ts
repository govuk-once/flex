import { z } from "zod";

export const BankValidationRequestSchema = z
  .object({
    sortCode: z.string().describe("Bank sort code"),

    accountNumber: z.string().describe("Account number"),

    rollNumber: z.string().describe("Roll number"),
  })
  .describe("GovUK App DWP - parameters to validate a customer's bank account");

export type BankValidationRequest = z.infer<typeof BankValidationRequestSchema>;
