import { z } from "zod";

export const BenefitTypeSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    frequency: z.string(),
    url: z.string(),
  })
  .describe("GovUK App DWP - A benefit type.");

export type BenefitType = z.infer<typeof BenefitTypeSchema>;

export const BenefitTypeResponseSchema = z
  .array(BenefitTypeSchema)
  .describe("GovUK App DWP - A container for benefit types");

export type BenefitTypeResponse = z.infer<typeof BenefitTypeResponseSchema>;
