import { z } from "zod";

export const NinoResponseSchema = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A Nino's details.");

export type NinoResponse = z.infer<typeof NinoResponseSchema>;
