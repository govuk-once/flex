import { IsoDateTime, NonEmptyString } from "@flex/utils";
import { z } from "zod";

export { JwkSetSchema } from "@flex/dvla-service-gateway";

/** Registrations are compared without spaces and in upper case */
export const normaliseRegistration = (registration: string) =>
  registration.replaceAll(/\s+/g, "").toUpperCase();

/** The vehicle's registration, matched against the user's own vehicles */
export const PaymentTokenQuerySchema = z.strictObject({
  registrationNumber: z
    .string()
    .transform(normaliseRegistration)
    .pipe(z.string().regex(/^[A-Z0-9]{2,7}$/))
    .describe(
      "The vehicle's registration. Spaces and case are ignored when matching",
    ),
});

export type PaymentTokenQuery = z.output<typeof PaymentTokenQuerySchema>;

export const PaymentTokenSchema = z.object({
  token: NonEmptyString.describe(
    "Compact JWE wrapping a signed JWT, to be POSTed to the DVLA payment flow",
  ),
  expiresAt: IsoDateTime.describe("When the token stops being accepted"),
});

export type PaymentToken = z.output<typeof PaymentTokenSchema>;
