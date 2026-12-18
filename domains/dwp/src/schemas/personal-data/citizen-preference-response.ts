import { z } from "zod";

export const CitizenPreferenceResponseSchema = z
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

export type CitizenPreferenceResponse = z.infer<
  typeof CitizenPreferenceResponseSchema
>;
