import { defineGateway } from "@flex/service-gateway";
import { NonEmptyString } from "@flex/utils";
import { z } from "zod";

import { DomainGroupsSchema } from "./src/schemas/domain/groups";
import {
  createIdentityRequestBodySchema,
  identitiesResponseSchema,
} from "./src/schemas/domain/identity";
import { inboundSaveLocalAuthorityRequestSchema } from "./src/schemas/domain/local-council";
import {
  domainNotificationsResponseSchema,
  inboundCreateOrUpdateNotificationsRequestSchema,
} from "./src/schemas/domain/notifications";
import {
  domainVisitedPagesSchema,
  inboundAddVisitedPageRequestSchema,
  inboundDeleteVisitedPagesQuerySchema,
} from "./src/schemas/domain/pages";
import { domainSearchesSchema } from "./src/schemas/domain/searches";
import {
  domainTopicsSchema,
  inboundUpdateSelectedTopicsRequestSchema,
} from "./src/schemas/domain/topics";
import { inboundCreateUserRequestSchema } from "./src/schemas/domain/user";

export const { config, createHandler } = defineGateway({
  name: "udp",
  environments: ["development", "staging", "production"],
  access: "isolated",
  resources: {
    consumerConfig: {
      type: "secret",
      path: "/udp/consumer-config-secret-arn",
      env: "FLEX_UDP_CONSUMER_CONFIG_SECRET_ARN",
      scope: "environment",
      config: z.object({
        apiAccountId: NonEmptyString,
        apiKey: NonEmptyString,
        apiUrl: NonEmptyString,
        consumerRoleArn: NonEmptyString,
        region: NonEmptyString,
        externalId: NonEmptyString.optional(),
      }),
    },
    consumerRole: {
      type: "role",
      path: "/udp/consumer-role-arn",
    },
    cmk: {
      type: "kms",
      path: "/udp/cmk-arn",
    },
  },
  routes: {
    "GET /v1/identities/:id": {
      name: "getIdentities",
      response: identitiesResponseSchema,
    },
    "GET /v1/identity/:serviceName": {
      name: "getIdentityLink",
      headers: {
        userId: { name: "User-Id", required: true },
      },
    },
    "GET /v1/notifications": {
      name: "getNotificationPreferences",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      response: domainNotificationsResponseSchema,
    },
    "POST /v1/identity/:serviceName/:identifier": {
      name: "createIdentityLink",
      body: createIdentityRequestBodySchema,
    },
    "POST /v1/notifications": {
      name: "updateNotificationPreferences",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: inboundCreateOrUpdateNotificationsRequestSchema,
      response: domainNotificationsResponseSchema,
    },
    "POST /v1/users": {
      name: "createUser",
      body: inboundCreateUserRequestSchema,
    },
    "DELETE /v1/identity/:serviceName/:identifier": {
      name: "deleteIdentityLink",
    },
    "DELETE /v1/notifications": {
      name: "deleteNotificationPreferences",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
    },
    "GET /v1/groups": {
      name: "getGroupSubscriptions",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      response: DomainGroupsSchema,
    },
    "GET /v1/personalisation/preferences/topics": {
      name: "getTopics",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      response: domainTopicsSchema,
    },
    "POST /v1/personalisation/preferences/topics": {
      name: "upsertTopics",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: inboundUpdateSelectedTopicsRequestSchema,
      response: domainTopicsSchema,
    },
    "POST /v1/groups": {
      name: "updateGroupSubscriptions",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: DomainGroupsSchema,
      response: DomainGroupsSchema,
    },
    "GET /v1/personalisation/activity/searches": {
      name: "getSearches",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      response: domainSearchesSchema,
    },
    "POST /v1/personalisation/activity/searches": {
      name: "upsertSearches",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: domainSearchesSchema,
      response: domainSearchesSchema,
    },
    "GET /v1/personalisation/activity/pages": {
      name: "getVisitedPages",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      response: domainVisitedPagesSchema,
    },
    "POST /v1/personalisation/activity/pages": {
      name: "addVisitedPage",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: inboundAddVisitedPageRequestSchema,
    },
    "POST /v1/personalisation/preferences/local-council": {
      name: "saveLocalAuthority",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      body: inboundSaveLocalAuthorityRequestSchema,
    },
    "DELETE /v1/personalisation/activity/pages": {
      name: "deleteVisitedPages",
      headers: {
        requestingServiceUserId: {
          name: "requesting-service-user-id",
          required: true,
        },
      },
      query: inboundDeleteVisitedPagesQuerySchema,
    },
  },
});
