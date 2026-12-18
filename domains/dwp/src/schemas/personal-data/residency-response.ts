import { z } from "zod";

export const ResidencyResponseSchema = z
  .object({
    address_line1: z.string(),
    address_line2: z.string(),
    post_town: z.string(),
    postcode: z.string().regex(/^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/),
  })
  .describe("GovUK App DWP - A customer's address.");

export type ResidencyResponse = z.infer<typeof ResidencyResponseSchema>;
