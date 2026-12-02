import { route } from "@domain";
import { getDvlaAuthToken, getUserLinkingId } from "@services/authentication";
import {
  handleDvlaErrorResponse,
  handleStandardErrors,
} from "@services/errors";
import { createPaymentToken } from "@services/payment-token";
import { status } from "http-status";

const endpoint = "POST /v1/customer/vehicle/:id/payment-token";

export const handler = route(endpoint, async (ctx) => {
  const { integrations, pathParams } = ctx;
  const { id: vehicleId } = pathParams;

  try {
    const [userLinkingId, auth] = await Promise.all([
      getUserLinkingId(ctx),
      getDvlaAuthToken(ctx),
    ]);

    // Fetching the vehicle with the user's linking ID proves they own it, and
    // gives us the registration from DVLA rather than trusting the app
    const response = await integrations.dvlaGetCustomerVehicle({
      path: `/${vehicleId}`,
      headers: { auth },
      query: { linkingId: userLinkingId },
    });

    handleStandardErrors(response, endpoint);

    const data = await createPaymentToken(
      ctx,
      userLinkingId,
      response.data.customerVehicleDetails,
    );

    return { status: status.OK, data };
  } catch (error: unknown) {
    return handleDvlaErrorResponse(error);
  }
});
