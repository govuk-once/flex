import { LocalAuthoritySchema } from "@flex/utils";
import type { z } from "zod";

export {
  type LocalAuthority,
  LocalAuthoritySchema,
  type ParentAuthority,
  ParentAuthoritySchema,
  type Tier,
  TierSchema,
} from "@flex/utils";

export const LocalAuthorityResponseSchema = LocalAuthoritySchema;

export type LocalAuthorityResponse = z.output<
  typeof LocalAuthorityResponseSchema
>;
