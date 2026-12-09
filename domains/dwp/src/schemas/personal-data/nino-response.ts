import { z } from "zod";

export const NinoDetails = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A Nino's details.");

export const NinoResponseSchema = z
  .object({
    data: NinoDetails,
  })
  .describe("GovUK App DWP - A container for Nino basic details");

export type NinoResponse = z.infer<typeof NinoResponseSchema>;
