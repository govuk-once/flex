import { z } from "zod";

export const GuidDetails = z
  .object({
    type: z.string(),
    identifier: z.string(),
  })
  .describe("GovUK App DWP - A customers' guid value");

export const GuidResponseSchema = z
  .object({
    data: GuidDetails,
  })
  .describe("GovUK App DWP - A container for the guid value");

export type GuidResponse = z.infer<typeof GuidResponseSchema>;
