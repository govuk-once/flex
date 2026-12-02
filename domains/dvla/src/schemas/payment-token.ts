import { IsoDateTime, NonEmptyString } from "@flex/utils";
import { z } from "zod";

export { JwkSetSchema } from "@flex/dvla-service-gateway";

export const PaymentTokenSchema = z.object({
  token: NonEmptyString.describe(
    "Compact JWE wrapping a signed JWT, to be POSTed to the DVLA payment flow",
  ),
  expiresAt: IsoDateTime.describe("When the token stops being accepted"),
});

export type PaymentToken = z.output<typeof PaymentTokenSchema>;
