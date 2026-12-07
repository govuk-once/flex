import { NonEmptyString } from "@flex/utils";
import { z } from "zod";

const JwkCommonSchema = z.object({
  use: NonEmptyString.optional(),
  alg: NonEmptyString.optional(),
  kid: NonEmptyString,
});

export const RsaJwkSchema = JwkCommonSchema.extend({
  kty: z.literal("RSA"),
  n: NonEmptyString,
  e: NonEmptyString,
});

export const EcJwkSchema = JwkCommonSchema.extend({
  kty: z.literal("EC"),
  crv: NonEmptyString,
  x: NonEmptyString,
  y: NonEmptyString,
});

/** DVLA's JWKS can hold both RSA and elliptic curve (EC) keys */
export const JwkSchema = z.discriminatedUnion("kty", [
  RsaJwkSchema,
  EcJwkSchema,
]);

export const JwkSetSchema = z.object({
  keys: z.array(JwkSchema),
});

export type Jwk = z.infer<typeof JwkSchema>;
export type JwkSet = z.infer<typeof JwkSetSchema>;
