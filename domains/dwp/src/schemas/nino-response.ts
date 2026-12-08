import { z } from "zod";

export const NinoDetails = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A Nino's details.");

export const NinoResponseSchema = z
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

    data: NinoDetails,
  })
  .describe("GovUK App DWP - A container for Nino basic details");

export type NinoResponse = z.infer<typeof NinoResponseSchema>;
