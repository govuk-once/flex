import { config, route } from "@domain";
import type { InferRouteContext } from "@flex/sdk";
import { normaliseRegistration } from "@schemas/payment-token";
import { getDvlaAuthToken, getUserLinkingId } from "@services/authentication";
import {
  handleDvlaErrorResponse,
  handleStandardErrors,
} from "@services/errors";
import {
  createPaymentToken,
  type PaymentTokenVehicle,
} from "@services/payment-token";
import createHttpError from "http-errors";
import { status } from "http-status";

const endpoint = "GET /v1/customer/payment-token";

type PaymentTokenContext = InferRouteContext<typeof config, typeof endpoint>;

export const handler = route(endpoint, async (ctx) => {
  // Respond as if the route doesn't exist, before calling UDP or DVLA
  if (!ctx.featureFlags.paymentTokenEnabled) {
    throw new createHttpError.NotFound();
  }

  try {
    const [userLinkingId, auth] = await Promise.all([
      getUserLinkingId(ctx),
      getDvlaAuthToken(ctx),
    ]);

    const vehicle = await findUserVehicle(ctx, auth, userLinkingId);

    const data = await createPaymentToken(ctx, userLinkingId, vehicle);

    return { status: status.OK, data };
  } catch (error: unknown) {
    return handleDvlaErrorResponse(error);
  }
});

/**
 * Finds the vehicle in the user's own vehicle list, which proves they own it,
 * and returns DVLA's record so the token never carries the app's registration.
 */
async function findUserVehicle(
  { integrations, logger, queryParams }: PaymentTokenContext,
  auth: string,
  linkingId: string,
): Promise<PaymentTokenVehicle> {
  const response = await integrations.dvlaGetCustomerVehicles({
    headers: { auth },
    query: { linkingId },
  });

  handleStandardErrors(response, endpoint);

  const vehicle = response.data.customerVehicles.find(
    ({ registrationNumber }) =>
      normaliseRegistration(registrationNumber) ===
      queryParams.registrationNumber,
  );

  if (!vehicle) {
    logger.info("Registration is not on the user's DVLA account");
    throw new createHttpError.NotFound();
  }

  return vehicle;
}
