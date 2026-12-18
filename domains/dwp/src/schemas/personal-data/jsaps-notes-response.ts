import { z } from "zod";

export const JSAPSNotesResponseSchema = z
  .array(
    z.object({
      createdDate: z.string(),
      note: z.string(),
    }),
  )
  .describe("GovUK App DWP - A container for the JSAPS Notes");

export type JSAPSNotesResponse = z.infer<typeof JSAPSNotesResponseSchema>;
