import { z } from "zod";

export const GuidResponseSchema = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A customers' guid value");

export type GuidResponse = z.infer<typeof GuidResponseSchema>;
