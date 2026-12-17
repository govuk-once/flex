import { z } from "zod";

export const CustomerCoreBioSchema = z
  .object({
    firstName: z.string(),
    middleName: z.string(),
    lastName: z.string(),
    dob: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
  })
  .describe("GovUK App DWP - A customers' core personal details");

export type CoreBioResponse = z.infer<typeof CustomerCoreBioSchema>;
