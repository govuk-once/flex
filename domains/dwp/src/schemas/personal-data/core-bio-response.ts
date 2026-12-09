import { z } from "zod";

export const CustomerCoreDetails = z
  .object({
    firstName: z.string(),
    middleName: z.string(),
    lastName: z.string(),
    dob: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
  })
  .describe("GovUK App DWP - A customers' core personal details");

export const CoreBioResponseSchema = z
  .object({
    data: CustomerCoreDetails,
  })
  .describe("GovUK App DWP - A container for customers' basic details");

export type CoreBioResponse = z.infer<typeof CoreBioResponseSchema>;
