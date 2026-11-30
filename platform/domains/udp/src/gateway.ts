import { createRestClient, mapApiResult } from "@flex/service-gateway";

import { createHandler } from "../gateway.config";
import { identitiesResponseSchema } from "./schemas/domain/identity";
import {
  GroupsResponseSchema,
  UpsertGroupsResponseSchema,
} from "./schemas/remote/groups";
import { notificationsResponseSchema } from "./schemas/remote/notifications";
import { VisitedPagesResponseSchema } from "./schemas/remote/pages";
import { SearchesResponseSchema } from "./schemas/remote/searches";
import {
  topicsResponseSchema,
  upsertTopicsResponseSchema,
} from "./schemas/remote/topics";

export const handler = createHandler({
  clients: ({ consumerConfig }) => ({
    api: createRestClient({
      baseUrl: consumerConfig.apiUrl,
      auth: {
        type: "sigv4",
        region: consumerConfig.region,
        roleArn: consumerConfig.consumerRoleArn,
        roleName: "consumer-session",
        externalId: consumerConfig.externalId,
      },
      headers: { "Content-Type": "application/json" },
    }),
  }),
  routes: {
    "GET /v1/identities/:id": ({
      clients: { api },
      resources: { consumerConfig },
      pathParams: { id },
    }) => {
      return api.get(`/v1/identity/app/${id}/linked-services`, {
        schema: identitiesResponseSchema,
        headers: { "x-api-key": consumerConfig.apiKey },
      });
    },
    "GET /v1/identity/:serviceName": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { userId },
      pathParams: { serviceName },
    }) => {
      return api.get("/v1/identity/exchange", {
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": userId,
        },
        query: { requiredService: serviceName },
      });
    },
    "GET /v1/notifications": async ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.get("/v1/notifications", {
        schema: notificationsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "POST /v1/identity/:serviceName/:identifier": ({
      clients: { api },
      resources: { consumerConfig },
      body,
      pathParams: { serviceName, identifier },
    }) => {
      const SIXTY_DAYS_IN_SECONDS = 60 * 24 * 60 * 60;

      return api.post(`/v1/identity/${serviceName}/${identifier}`, {
        headers: { "x-api-key": consumerConfig.apiKey },
        body: {
          ...body,
          expiresAt: Math.floor(Date.now() / 1000) + SIXTY_DAYS_IN_SECONDS,
        },
      });
    },
    "POST /v1/notifications": async ({
      clients: { api },
      resources: { consumerConfig },
      body,
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.post("/v1/notifications", {
        schema: notificationsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
        body: { data: body, requestingServiceUserId },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "POST /v1/users": ({
      clients: { api },
      resources: { consumerConfig },
      body,
    }) => {
      return api.post("/v1/user", {
        headers: { "x-api-key": consumerConfig.apiKey },
        body: { pushId: body.pushId, appId: body.userId },
      });
    },
    "DELETE /v1/identity/:serviceName/:identifier": ({
      clients: { api },
      resources: { consumerConfig },
      pathParams: { serviceName, identifier },
    }) => {
      return api.delete(`/v1/identity/${serviceName}/${identifier}`, {
        headers: { "x-api-key": consumerConfig.apiKey },
      });
    },
    "DELETE /v1/notifications": ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      return api.delete("/v1/notifications", {
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });
    },
    "POST /v1/personalisation/preferences/topics": async ({
      clients: { api },
      resources: { consumerConfig },
      body,
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.post("/v1/personalisation/preferences/topics", {
        schema: upsertTopicsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
          "requested-at": new Date().toISOString(),
        },
        body: { data: body },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "GET /v1/personalisation/preferences/topics": async ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.get("/v1/personalisation/preferences/topics", {
        schema: topicsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "GET /v1/groups": async ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.get("/v1/groups", {
        schema: GroupsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data.groups);
    },
    "POST /v1/groups": async ({
      clients: { api },
      resources: { consumerConfig },
      body,
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.post("/v1/groups", {
        schema: UpsertGroupsResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
        body: {
          data: {
            groups: body,
          },
          requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data.groups);
    },
    "POST /v1/personalisation/activity/searches": async ({
      clients: { api },
      resources: { consumerConfig },
      body,
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.post("/v1/personalisation/activity/searches", {
        schema: SearchesResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
          "requested-at": new Date().toISOString(),
        },
        body: { data: body },
      });
      return mapApiResult(result, ({ data }) => data);
    },
    "GET /v1/personalisation/activity/searches": async ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.get("/v1/personalisation/activity/searches", {
        schema: SearchesResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "GET /v1/personalisation/activity/pages": async ({
      clients: { api },
      resources: { consumerConfig },
      headers: { requestingServiceUserId },
    }) => {
      const result = await api.get("/v1/personalisation/activity/pages", {
        schema: VisitedPagesResponseSchema,
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
        },
      });

      return mapApiResult(result, ({ data }) => data);
    },
    "POST /v1/personalisation/activity/pages": ({
      clients: { api },
      resources: { consumerConfig },
      body,
      headers: { requestingServiceUserId },
    }) => {
      return api.post("/v1/personalisation/activity/pages", {
        headers: {
          "x-api-key": consumerConfig.apiKey,
          "requesting-service": "app",
          "requesting-service-user-id": requestingServiceUserId,
          "requested-at": new Date().toISOString(),
        },
        body: { data: body },
      });
    },
  },
});
