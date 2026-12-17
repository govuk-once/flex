import { z } from "zod";

export const GuidDetailsSchema = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A customers' guid value");

export type GuidResponse = z.infer<typeof GuidDetailsSchema>;
