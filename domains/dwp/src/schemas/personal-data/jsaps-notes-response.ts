import { z } from "zod";

export const JSAPSNotesDetails = z
  .object({
    createdDate: z.string(),
    note: z.string(),
  })
  .describe("GovUK App DWP - A customers' JSAPS Notes");

export const JSAPSNotesResponseSchema = z
  .object({
    data: z.array(JSAPSNotesDetails),
  })
  .describe("GovUK App DWP - A container for the JSAPS Notes");

export type JSAPSNotesResponse = z.infer<typeof JSAPSNotesResponseSchema>;
