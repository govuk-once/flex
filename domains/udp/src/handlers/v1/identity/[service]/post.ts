import { route } from "@domain";
import {
  deleteServiceIdentity,
  getServiceIdentityLink,
  postServiceIdentity,
} from "@services/identity";
import { extractServiceId } from "@services/linkingId";
import createHttpError from "http-errors";
import status from "http-status";

export const handler = route("POST /v1/identity/:service", async (ctx) => {
  const { pathParams, auth, logger, headers } = ctx;
  const { linkingToken, accessToken } = headers;
  const service = pathParams.service.toLowerCase();

  const result = await extractServiceId(
    service,
    linkingToken,
    accessToken,
    ctx,
  );
  if (result === null) {
    logger.error(`Failed to get linking id`, {
      service,
    });
    throw new createHttpError.Unauthorized();
  }

  const { serviceId, expiresAt } = result;

  const identity = await getServiceIdentityLink(auth.userId, service);

  if (identity) {
    if (identity.serviceId === serviceId) {
      /** Re-post to refresh the link's expiry. UDP's create overwrites an existing link */
      await postServiceIdentity(serviceId, service, expiresAt);
      return { status: status.NO_CONTENT };
    }

    /** Remove old linking ID and update with new linking ID */
    await deleteServiceIdentity(identity.serviceName, identity.serviceId);
  }

  await postServiceIdentity(serviceId, service, expiresAt);

  return { status: status.CREATED };
});
