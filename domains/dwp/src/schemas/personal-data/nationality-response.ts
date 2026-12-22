import { z } from "zod";

export const NationalityResponseSchema = z
  .object({
    nationality: z.string(),
  })
  .describe("GovUK App DWP - A container for the Nationality");

export type NationalityResponse = z.infer<typeof NationalityResponseSchema>;
