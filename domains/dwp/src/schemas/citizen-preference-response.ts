import { z } from "zod";

export const CitizenPreferenceDetails = z
  .object({
    mobileNumbers: z.array(z.string()),
    landlinesNumber: z.array(z.string()),
    emailAddresses: z.array(z.string()),
    correspondenceIsResidential: z.boolean(),
    correspondenceAddresses: z.array(z.string()),
    languagePreferences: z.string().length(2).optional(),
    reasonableAdjustments: z.array(z.string()),
  })
  .describe("GovUK App DWP - A customer's references.");

export const CitizenPreferenceResponseSchema = z
  .object({
    statusCode: z
      .string()
      .min(3)
      .regex(/^\d{3}$/)
      .describe("Status code"),

    status: z
      .string()
      .regex(/^[a-zA-Z]*$/)
      .describe("Status text"),

    data: CitizenPreferenceDetails,
  })
  .describe("GovUK App DWP - A container for customers' preferences");

export type CitizenPreferenceResponse = z.infer<
  typeof CitizenPreferenceResponseSchema
>;
