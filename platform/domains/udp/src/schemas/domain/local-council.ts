import { NonEmptyString, Slug, Url } from "@flex/utils";
import { z } from "zod";

const tierSchema = z.enum([
  "county",
  "district",
  "unitary",
  "metropolitan",
  "london_borough",
]);

const authorityFields = z.object({
  name: NonEmptyString,
  homepageUrl: Url,
  tier: tierSchema,
  slug: Slug,
});

export const inboundSaveLocalAuthorityRequestSchema = z.object({
  localAuthority: authorityFields.extend({
    parent: authorityFields.optional(),
  }),
});
