import { z } from "zod";

export const NationalityResponseSchema = z
  .object({
    data: z.string(),
  })
  .describe("GovUK App DWP - A container for the Nationality");

export type NationalityResponse = z.infer<typeof NationalityResponseSchema>;
