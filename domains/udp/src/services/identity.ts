import { routeContext } from "@domain";
import { UserId } from "@flex/utils";
import {
  CreateServiceIdentityLinkRequest,
  DeleteServiceIdentityLinkResponse,
  GetServiceIdentityLinkResponse,
} from "@schemas/identity";
import createHttpError from "http-errors";

type PostRoute = "POST /v1/identity/:service";
type DeleteRoute = "DELETE /v1/identity/:service";
type GetRoute = "GET /v1/identity/:service";
type GetRoutePrivate = "GET /v1/identity/:service [private]";

type DeleteIdentityRoutes = PostRoute | DeleteRoute;
type GetIdentityRoutes = GetRoute | GetRoutePrivate | DeleteIdentityRoutes;

const postCtx = routeContext<PostRoute>;
const deleteCtx = routeContext<DeleteIdentityRoutes>;
const getCtx = routeContext<GetIdentityRoutes>;

export async function postServiceIdentity(
  serviceId: string,
  service: string,
  expiresAt?: number,
) {
  const { auth, integrations, logger } = postCtx();
  const { userId } = auth;

  const result =
    await integrations.udpCreateIdentity<CreateServiceIdentityLinkRequest>({
      path: `/${service}/${serviceId}`,
      body: { appId: userId, ...(expiresAt !== undefined && { expiresAt }) },
    });

  if (!result.ok) {
    logger.error(`Failed to link service identity`, {
      userId,
      service,
      serviceId,
      error: result.error,
    });

    throw new createHttpError.BadGateway();
  }

  logger.info("Service identity linked successfully", {
    userId,
    service,
    serviceId,
  });
}

export async function deleteServiceIdentity(
  service: string,
  serviceId: string,
) {
  const { auth, integrations, logger } = deleteCtx();
  const { userId } = auth;

  const result =
    await integrations.udpDeleteIdentity<DeleteServiceIdentityLinkResponse>({
      path: `/${service}/${serviceId}`,
    });

  if (!result.ok) {
    logger.error("Failed to unlink service identity", {
      userId,
      service,
      serviceId,
      error: result.error,
    });

    throw new createHttpError.BadGateway();
  }

  logger.info("Service identity unlinked successfully");
}

export async function getServiceIdentityLink(
  userId: UserId,
  service: string,
): Promise<GetServiceIdentityLinkResponse | null> {
  const { integrations, logger } = getCtx();

  const result =
    await integrations.udpGetIdentity<GetServiceIdentityLinkResponse>({
      path: `/${service}`,
      headers: { "User-Id": userId },
    });

  if (!result.ok) {
    if (result.error.status === 404) {
      logger.debug("Service identity link not found", { userId, service });
      return null;
    }

    logger.error("Failed to fetch service identity", {
      userId,
      service,
      error: result.error,
    });
    throw new createHttpError.BadGateway();
  }

  logger.debug("Service identity link found");
  return result.data;
}
