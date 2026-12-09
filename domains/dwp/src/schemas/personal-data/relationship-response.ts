import { z } from "zod";

export const Relations = z
  .object({
    firstName: z.string(),
    middleName: z.string(),
    lastName: z.string(),
    dob: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/),
    relationshipType: z.string(),
    relationshipTypeName: z.string(),
    guid: z.string(),
  })
  .describe("GovUK App DWP - A relation's details");

export const Relationships = z
  .object({
    pab: z.array(Relations),
    partner: z.array(Relations),
    care: z.array(Relations),
  })
  .describe("GovUK App DWP - A customers' relationships");

export const RelationshipResponseSchema = z
  .object({
    data: Relationships,
  })
  .describe("GovUK App DWP - A container for the relationships");

export type RelationshipResponse = z.infer<typeof RelationshipResponseSchema>;
