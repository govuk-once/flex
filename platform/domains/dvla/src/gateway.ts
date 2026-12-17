import { clearCaches } from "@aws-lambda-powertools/parameters";
import { logger } from "@flex/logging";
import type { ApiResult } from "@flex/sdk";
import { createRestClient, type GatewayLambda } from "@flex/service-gateway";

import { createHandler } from "../gateway.config";
import { JwkSetSchema } from "./schemas/domain/wellKnownJwk";
import type { JwkSet } from "./schemas/remote/wellKnownJwk";

/** Refetch periodically so a key DVLA rotate in is picked up by warm Lambdas */
const JWKS_CACHE_TTL_MS = 60 * 60 * 1000;

/** Only successful fetches are cached */
let jwksCache: { result: ApiResult<JwkSet>; expiresAt: number } | undefined;
let authCache: { result: ApiResult<unknown>; exp: number } | undefined;

function getJwtExp(token: string): number | undefined {
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString(),
    );
    if (typeof payload === "object" && payload !== null && "exp" in payload) {
      const { exp } = payload;
      return typeof exp === "number" ? exp : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const baseHandler = createHandler({
  clients: ({ consumerConfig }) => {
    // The inbound x-correlation-id is forwarded automatically by flexFetch
    return {
      api: createRestClient({
        baseUrl: consumerConfig.apiUrl,
        auth: { type: "public" },
      }),
      jwks: createRestClient({
        baseUrl: consumerConfig.wellKnownJwkUrl,
        auth: { type: "public" },
        headers: { "Content-Type": "application/json" },
      }),
    };
  },
  routes: {
    "GET /v1/authenticate": async ({
      clients: { api },
      resources: { consumerConfig },
    }) => {
      const now = Math.floor(Date.now() / 1000);
      if (authCache?.result.ok && authCache.exp > now + 60) {
        return authCache.result;
      }

      const result = await api.post("/thirdparty-access/v1/authenticate", {
        body: {
          userName: consumerConfig.apiUsername,
          password: consumerConfig.apiPassword, // pragma: allowlist secret
        },
      });

      if (result.ok) {
        const token = (result.data as { "id-token"?: string })["id-token"];
        if (token) {
          const exp = getJwtExp(token);
          if (exp) {
            authCache = { result, exp };
          }
        }
      }

      return result;
    },
    "GET /v1/customer/licence": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      queryParams: { linkingId },
    }) => {
      return api.post(
        "/govuk-app-service/v1/retrieve-customer-driving-licence",
        {
          headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
          body: { linkingId },
        },
      );
    },
    "GET /v1/customer/vehicles": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      queryParams: { linkingId },
    }) => {
      return api.post("/govuk-app-service/v1/find-customer-vehicles", {
        headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
        body: { linkingId },
      });
    },
    "GET /v1/customer/vehicle/:id": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      pathParams: { id },
      queryParams: { linkingId },
    }) => {
      return api.post(
        "/govuk-app-service/v1/retrieve-customer-vehicle-by-vehicle-id",
        {
          headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
          body: { linkingId, vehicleId: id },
        },
      );
    },
    "GET /v1/vehicle-enquiry/:id": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      pathParams: { id },
    }) => {
      return api.post("/govuk-app-service/v1/retrieve-vehicle-by-vrn", {
        headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
        body: { registrationNumber: id },
      });
    },
    "GET /v1/well-known-jwks": async ({ clients: { jwks } }) => {
      if (jwksCache && jwksCache.expiresAt > Date.now()) {
        return jwksCache.result;
      }

      const result = await jwks.get("/.well-known/jwks.json", {
        schema: JwkSetSchema,
      });

      if (result.ok) {
        jwksCache = { result, expiresAt: Date.now() + JWKS_CACHE_TTL_MS };
        return result;
      }

      // Keep serving the last good JWKS so a DVLA outage doesn't break callers
      // once the cache expires. It's refetched on the next request.
      if (jwksCache) {
        logger.warn("Failed to refresh DVLA JWKS, using the cached copy", {
          status: result.error.status,
        });
        return jwksCache.result;
      }

      return result;
    },
    "POST /v1/share-code": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      queryParams: { linkingId },
    }) => {
      return api.post(
        "/govuk-app-service/v1/create-driving-licence-share-code",
        {
          headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
          body: { linkingId },
        },
      );
    },
    "POST /v1/share-code/:id/cancel": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      pathParams: { id },
      queryParams: { linkingId },
    }) => {
      return api.post(
        "/govuk-app-service/v1/cancel-driving-licence-share-code",
        {
          headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
          body: { linkingId, tokenId: id },
        },
      );
    },
    "POST /v1/test-notification/:id": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      pathParams: { id },
    }) => {
      return api.post("/govuk-app-service/v1/test-notification", {
        headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
        body: { linkingId: id },
      });
    },
    "POST /v1/unlink-user/:id": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { auth },
      pathParams: { id },
    }) => {
      return api.post("/govuk-app-service/v1/unlink-customer", {
        headers: { Authorization: auth, "X-API-KEY": consumerConfig.apiKey },
        body: { linkingId: id },
      });
    },
  },
});

export const handler: GatewayLambda = async (event, context) => {
  const result = await baseHandler(event, context);

  if (
    typeof result === "object" &&
    (result.statusCode === 401 || result.statusCode === 403)
  ) {
    const isGatewayAuthRoute = event.path.endsWith("/v1/authenticate");

    logger.info(
      isGatewayAuthRoute
        ? "Gateway auth failure, clearing caches and retrying"
        : "Caller auth failure, clearing secret cache and retrying",
      { statusCode: result.statusCode, path: event.path },
    );

    clearCaches();
    if (isGatewayAuthRoute) {
      authCache = undefined;
    }

    return baseHandler(event, context);
  }

  return result;
};
