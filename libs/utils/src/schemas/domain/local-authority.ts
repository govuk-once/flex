import { z } from "zod";

import { NonEmptyString, Slug, Url } from "../common";

export const TierSchema = z.enum([
  "county",
  "district",
  "unitary",
  "metropolitan",
  "london_borough",
]);
export type Tier = z.output<typeof TierSchema>;

export const ParentAuthoritySchema = z.object({
  name: NonEmptyString,
  homepageUrl: Url,
  tier: TierSchema,
  slug: Slug,
});
export type ParentAuthority = z.output<typeof ParentAuthoritySchema>;

export const LocalAuthoritySchema = z.object({
  localAuthority: ParentAuthoritySchema.extend({
    parent: ParentAuthoritySchema.optional(),
  }),
});
export type LocalAuthority = z.output<typeof LocalAuthoritySchema>;
