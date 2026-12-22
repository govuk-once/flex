import type { HttpFixture } from "@flex/testing";
import { it, timestamp } from "@flex/testing";
import { describe, expect, vi } from "vitest";

import { handler } from "./gateway";

vi.mock("@flex/sdk", async (importOriginal) => ({
  ...(await importOriginal()),
  createSigv4FetchWithCredentials:
    ({ baseUrl }: { baseUrl: string }) =>
    (path: string, options?: RequestInit) => ({
      request: fetch(`${baseUrl}${path}`, options),
      abort: vi.fn(),
    }),
}));

const mockUserId = "test-user-id";
const mockPushId = "test-push-id";
const mockService = "test-service";
const mockIdentity = "test-identity";
const mockIdentityLink = { identity: mockIdentity };
const mockLinkedService = { serviceName: "dvla" };
const mockLinkedServiceWithTtl = { serviceName: "hmrc", ttl: 1893456000 };
const mockIdentities = {
  linkedServices: [mockLinkedService, mockLinkedServiceWithTtl],
};
const mockRequestingServiceUserId = "test-requesting-service-user-id";
const mockUpstreamNotifications = {
  data: { consentStatus: "accepted", pushId: mockPushId },
};
const mockNotifications = { consentStatus: "accepted", pushId: mockPushId };

const mockSecretArn =
  "arn:aws:secretsmanager:eu-west-2:123456789012:secret:udp-consumer";

const mockConsumerConfig = {
  apiAccountId: "123456789012",
  apiKey: "test-api-key", // pragma: allowlist secret
  apiUrl: "https://udp-api.example.com",
  consumerRoleArn: "arn:aws:iam::123456789012:role/udp-consumer-role",
  region: "eu-west-2",
  externalId: "test-external-id",
};
const mockNow = new Date(timestamp);
const mockHeaders = {
  apiKey: { "x-api-key": mockConsumerConfig.apiKey }, // pragma: allowlist secret
  withServiceUserId: (requestingServiceUserId: string) => ({
    "x-api-key": mockConsumerConfig.apiKey,
    "requesting-service": "app",
    "requesting-service-user-id": requestingServiceUserId,
  }),
  withServiceUserIdRequestedAt: {
    "x-api-key": mockConsumerConfig.apiKey,
    "requesting-service": "app",
    "requesting-service-user-id": mockRequestingServiceUserId,
    "requested-at": mockNow.toISOString(),
  },
};
const mockUpstreamGroups = {
  data: {
    groups: [
      { Namespace: "travel", Group: "test country", Type: "NOTIFICATION" },
      {
        Namespace: "travel",
        Group: "test country",
        Subgroup: "test frequency",
        Type: "NOTIFICATION",
      },
    ],
  },
};
const mockGroupsBody = [
  { Namespace: "travel", Group: "test country", Type: "NOTIFICATION" as const },
];

const mockSearches = {
  searches: {
    selectedSearches: [
      { term: "a term 1", timestamp: "2026-11-04T13:45:00Z" },
      { term: "a term 2", timestamp: "2026-11-04T13:45:00Z" },
    ],
  },
};
const mockSearchesEmpty = { searches: { selectedSearches: [] } };
const mockUpstreamSearches = { data: mockSearches };
const mockUpstreamSearchesEmpty = { data: mockSearchesEmpty };

const mockPages = [
  {
    id: "abcd1234",
    title: "Page title",
    date: 1760000000,
    url: "https://www.gov.uk/page-one",
  },
  {
    id: "dcba4321",
    title: "Another page",
    date: 1760000100,
    url: "https://www.gov.uk/page-two",
  },
];

const mockTopics = {
  topics: {
    selectedTopics: [
      { id: "topic-1", title: "Topic One" },
      { id: "topic-2", title: "Topic Two" },
    ],
  },
};
const mockUpstreamTopics = { data: mockTopics };
const mockTopicsEmpty = { topics: { selectedTopics: [] } };
const mockUpstreamTopicsEmpty = { data: mockTopicsEmpty };

const useFixedDate = () => {
  it.beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(mockNow);

    return () => {
      vi.useRealTimers();
    };
  });
};

const stubConsumerConfig = (http: HttpFixture) =>
  http
    .url("https://secretsmanager.eu-west-2.amazonaws.com")
    .post("/")
    .reply(200, {
      ARN: mockSecretArn,
      Name: "udp-consumer",
      SecretString: JSON.stringify(mockConsumerConfig),
    });

describe("UDP Service Gateway", () => {
  it.beforeEach(({ env }) => {
    env.set({ FLEX_UDP_CONSUMER_CONFIG_SECRET_ARN: mockSecretArn });
  });

  describe("Error handling", () => {
    it("returns 404 for an unknown route", async ({ platform }) => {
      const result = await handler(
        platform.gatewayEvent.get("/v1/should-throw"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(404, { body: { message: "Route not found" } }),
      );
    });

    it("returns 502 when the upstream service returns 5xx", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/notifications", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(500);

      const result = await handler(
        platform.gatewayEvent.get("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(502, {
          body: { message: "UDP upstream service unavailable" },
        }),
      );
    });

    it("returns passthrough error provided by the upstream error response", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/notifications", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(404, { key: "value" });

      const result = await handler(
        platform.gatewayEvent.get("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(404, {
          body: { message: "Not Found", error: { key: "value" } },
        }),
      );
    });

    it("returns 400 when a required header is missing", async ({
      platform,
    }) => {
      const result = await handler(
        platform.gatewayEvent.get("/v1/notifications"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(400, {
          body: {
            message: "Missing headers: requesting-service-user-id",
            headers: ["requesting-service-user-id"],
          },
        }),
      );
    });
  });

  describe("GET /v1/identities/:id", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the linked services for the given ID", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get(`/v1/identity/app/${mockUserId}/linked-services`, {
          headers: mockHeaders.apiKey,
        })
        .reply(200, mockIdentities);

      const result = await handler(
        platform.gatewayEvent.get(`/v1/identities/${mockUserId}`),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockIdentities }),
      );
    });
  });

  describe("GET /v1/identity/:serviceName", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the identity link for the given service", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/identity/exchange", {
          headers: mockHeaders.withServiceUserId(mockUserId),
          query: { requiredService: mockService },
        })
        .reply(200, mockIdentityLink);

      const result = await handler(
        platform.gatewayEvent.get(`/v1/identity/${mockService}`, {
          headers: { "User-Id": mockUserId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockIdentityLink }),
      );
    });
  });

  describe("GET /v1/notifications", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the notification preferences for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/notifications", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamNotifications);

      const result = await handler(
        platform.gatewayEvent.get("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockNotifications }),
      );
    });
  });

  describe("POST /v1/identity/:serviceName/:identifier", () => {
    useFixedDate();

    const sixtyDaysInSeconds = 60 * 24 * 60 * 60;
    const mockExpiresAt =
      Math.floor(mockNow.getTime() / 1000) + sixtyDaysInSeconds;

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("links the service identity for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post(`/v1/identity/${mockService}/${mockIdentity}`, {
          headers: mockHeaders.apiKey,
          body: { appId: mockUserId, expiresAt: mockExpiresAt },
        })
        .reply(201);

      const result = await handler(
        platform.gatewayEvent.post(
          `/v1/identity/${mockService}/${mockIdentity}`,
          { body: { appId: mockUserId } },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(201));
    });
  });

  describe("POST /v1/notifications", () => {
    useFixedDate();

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the updated notification preferences for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/notifications", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: {
            data: { consentStatus: "accepted" },
            requestingServiceUserId: mockRequestingServiceUserId,
          },
        })
        .reply(200, mockUpstreamNotifications);

      const result = await handler(
        platform.gatewayEvent.post("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: { consentStatus: "accepted" },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockNotifications }),
      );
    });

    it("returns 409 when upstream reports a conflict", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/notifications", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: {
            data: { consentStatus: "accepted" },
            requestingServiceUserId: mockRequestingServiceUserId,
          },
        })
        .reply(409);

      const result = await handler(
        platform.gatewayEvent.post("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: { consentStatus: "accepted" },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(409, {
          body: { message: "Conflict" },
        }),
      );
    });
  });

  describe("POST /v1/users", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    const mockCreatedUser = { message: "User created" };

    it("returns the created user", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/user", {
          headers: mockHeaders.apiKey,
          body: { pushId: mockPushId, appId: mockUserId },
        })
        .reply(200, mockCreatedUser);

      const result = await handler(
        platform.gatewayEvent.post("/v1/users", {
          body: { pushId: mockPushId, userId: mockUserId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockCreatedUser }),
      );
    });
  });

  describe("DELETE /v1/identity/:serviceName/:identifier", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("unlinks the service identity", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .delete(`/v1/identity/${mockService}/${mockIdentity}`, {
          headers: mockHeaders.apiKey,
        })
        .reply(204);

      const result = await handler(
        platform.gatewayEvent.delete(
          `/v1/identity/${mockService}/${mockIdentity}`,
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(204));
    });
  });

  describe("DELETE /v1/notifications", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("deletes the notification preferences for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .delete("/v1/notifications", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(204);

      const result = await handler(
        platform.gatewayEvent.delete("/v1/notifications", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(204));
    });
  });

  describe("GET /v1/personalisation/preferences/topics", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns selectedTopics for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/preferences/topics", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamTopics);

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/preferences/topics", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockTopics }),
      );
    });

    it("returns empty selectedTopics for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/preferences/topics", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamTopicsEmpty);

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/preferences/topics", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockTopicsEmpty }),
      );
    });
  });

  describe("POST /v1/personalisation/preferences/topics", () => {
    useFixedDate();

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns updated selectedTopics for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/topics", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockTopics },
        })
        .reply(200, mockUpstreamTopics);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/preferences/topics", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockTopics,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockTopics }),
      );
    });

    it("returns empty selectedTopics when clearing all topics", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/topics", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockTopicsEmpty },
        })
        .reply(200, mockUpstreamTopicsEmpty);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/preferences/topics", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockTopicsEmpty,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockTopicsEmpty }),
      );
    });

    it("returns 409 when upstream reports a conflict", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/topics", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockTopics },
        })
        .reply(409);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/preferences/topics", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockTopics,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(409, {
          body: { message: "Conflict" },
        }),
      );
    });
  });

  describe("GET /v1/groups", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });
    const mockGroups = mockUpstreamGroups.data.groups;

    it("returns the group subscriptions for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/groups", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamGroups);

      const result = await handler(
        platform.gatewayEvent.get("/v1/groups", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockGroups }),
      );
    });
  });

  describe("POST /v1/groups", () => {
    useFixedDate();

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    const mockUpstreamGroupsResponse = {
      data: {
        groups: mockGroupsBody,
      },
    };

    it("returns the updated group subscriptions for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/groups", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: {
            data: {
              groups: mockGroupsBody,
            },
            requestingServiceUserId: mockRequestingServiceUserId,
          },
        })
        .reply(200, mockUpstreamGroupsResponse);

      const result = await handler(
        platform.gatewayEvent.post("/v1/groups", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockGroupsBody,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockGroupsBody }),
      );
    });

    it("returns 409 when upstream reports a conflict", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/groups", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: {
            data: {
              groups: mockGroupsBody,
            },
            requestingServiceUserId: mockRequestingServiceUserId,
          },
        })
        .reply(409);

      const result = await handler(
        platform.gatewayEvent.post("/v1/groups", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockGroupsBody,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(409, {
          body: { message: "Conflict" },
        }),
      );
    });
  });

  describe("GET /v1/personalisation/activity/searches", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns searches for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/activity/searches", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamSearches);

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/activity/searches", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockSearches }),
      );
    });

    it("returns empty searches for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/activity/searches", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, mockUpstreamSearchesEmpty);

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/activity/searches", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockSearchesEmpty }),
      );
    });
  });

  describe("POST /v1/personalisation/activity/searches", () => {
    useFixedDate();

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("updates to selectedSearches for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/activity/searches", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockSearches },
        })
        .reply(200, mockUpstreamSearches);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/searches", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockSearches,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockSearches }),
      );
    });

    it("updates to empty selectedSearches when clearing all searches", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/activity/searches", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockSearchesEmpty },
        })
        .reply(200, mockUpstreamSearchesEmpty);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/searches", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockSearchesEmpty,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockSearchesEmpty }),
      );
    });

    it("returns 409 when upstream reports a conflict", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/activity/searches", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockSearchesEmpty },
        })
        .reply(409);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/searches", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockSearchesEmpty,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(409, {
          body: { message: "Conflict" },
        }),
      );
    });
  });

  describe("GET /v1/personalisation/activity/pages", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the visited pages for the requesting user", async ({
      http,
      platform,
    }) => {
      const [mockPage] = mockPages;
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/activity/pages", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(200, {
          data: mockPage,
          last_updated: "2026-12-01T11:11:28.952Z",
        });

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: [mockPage] }),
      );
    });

    it("returns 404 when UDP does not know the user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .get("/v1/personalisation/activity/pages", {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
        })
        .reply(404, { key: "value" });

      const result = await handler(
        platform.gatewayEvent.get("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(404, {
          body: { message: "Not Found", error: { key: "value" } },
        }),
      );
    });
  });

  describe("POST /v1/personalisation/activity/pages", () => {
    useFixedDate();

    const [mockPage] = mockPages;

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("stores a visited page for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/activity/pages", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockPage },
        })
        .reply(200);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockPage,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(200));
    });

    it("returns 409 when upstream reports a conflict", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/activity/pages", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: mockPage },
        })
        .reply(409);

      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: mockPage,
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(409, {
          body: { message: "Conflict" },
        }),
      );
    });
  });

  describe("POST /v1/personalisation/preferences/local-council", () => {
    useFixedDate();

    const body = {
      localAuthority: {
        name: "Bristol City Council",
        homepageUrl: "https://www.bristol.gov.uk/",
        tier: "unitary",
        slug: "bristol",
      },
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("saves the local authority for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/local-council", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: body },
        })
        .reply(200);

      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          {
            headers: {
              "requesting-service-user-id": mockRequestingServiceUserId,
            },
            body,
          },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(200));
    });

    it("forwards the optional parent authority", async ({ http, platform }) => {
      const bodyWithParent = {
        localAuthority: {
          name: "Derbyshire Dales District Council",
          homepageUrl: "https://www.derbyshiredales.gov.uk/",
          tier: "district",
          slug: "derbyshire-dales",
          parent: {
            name: "Derbyshire County Council",
            homepageUrl: "https://www.derbyshire.gov.uk/",
            tier: "county",
            slug: "derbyshire",
          },
        },
      };

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/local-council", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: bodyWithParent },
        })
        .reply(200);

      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          {
            headers: {
              "requesting-service-user-id": mockRequestingServiceUserId,
            },
            body: bodyWithParent,
          },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(200));
    });

    it("returns 502 when the upstream service returns 5xx", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/v1/personalisation/preferences/local-council", {
          headers: mockHeaders.withServiceUserIdRequestedAt,
          body: { data: body },
        })
        .reply(500);

      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          {
            headers: {
              "requesting-service-user-id": mockRequestingServiceUserId,
            },
            body,
          },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(502, {
          body: { message: "UDP upstream service unavailable" },
        }),
      );
    });
  });

  describe("POST /v1/personalisation/preferences/local-council validation", () => {
    const localAuthority = {
      name: "Bristol City Council",
      homepageUrl: "https://www.bristol.gov.uk/",
      tier: "unitary",
      slug: "bristol",
    };

    it("returns 400 when the requesting-service-user-id header is missing", async ({
      platform,
    }) => {
      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          { body: { localAuthority } },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(400, {
          body: {
            message: "Missing headers: requesting-service-user-id",
            headers: ["requesting-service-user-id"],
          },
        }),
      );
    });

    it("returns 400 when the parent authority is invalid", async ({
      platform,
    }) => {
      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          {
            headers: {
              "requesting-service-user-id": mockRequestingServiceUserId,
            },
            body: {
              localAuthority: {
                ...localAuthority,
                parent: { ...localAuthority, homepageUrl: "not-a-url" },
              },
            },
          },
        ),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 400 });
    });

    it("returns 400 when the body is invalid", async ({ platform }) => {
      const result = await handler(
        platform.gatewayEvent.post(
          "/v1/personalisation/preferences/local-council",
          {
            headers: {
              "requesting-service-user-id": mockRequestingServiceUserId,
            },
            body: {
              localAuthority: { ...localAuthority, tier: "parish" },
            },
          },
        ),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 400 });
    });
  });

  describe("POST /v1/personalisation/activity/pages validation", () => {
    const [mockPage] = mockPages;

    it.for([
      { reason: "url is invalid", page: { ...mockPage, url: "not-a-url" } },
      { reason: "date is not an integer", page: { ...mockPage, date: 1.5 } },
      { reason: "id is missing", page: { ...mockPage, id: undefined } },
    ])("returns 400 when $reason", async ({ page }, { platform }) => {
      const result = await handler(
        platform.gatewayEvent.post("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          body: page,
        }),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 400 });
    });
  });

  describe("DELETE /v1/personalisation/activity/pages", () => {
    const path = "/v1/personalisation/activity/pages";
    const headers = {
      "requesting-service-user-id": mockRequestingServiceUserId,
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("deletes the given pages for the requesting user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .delete(path, {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
          query: { ids: "abcd1234,dcba4321" },
        })
        .reply(204);

      const result = await handler(
        platform.gatewayEvent.delete(path, {
          headers,
          query: { ids: "abcd1234,dcba4321" },
        }),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 204 });
    });

    it("deletes all pages when all=true", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .delete(path, {
          headers: mockHeaders.withServiceUserId(mockRequestingServiceUserId),
          query: { all: "true" },
        })
        .reply(204);

      const result = await handler(
        platform.gatewayEvent.delete(path, {
          headers,
          query: { all: "true" },
        }),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 204 });
    });
  });

  describe("DELETE /v1/personalisation/activity/pages validation", () => {
    it("returns 400 when all is not a boolean", async ({ platform }) => {
      const result = await handler(
        platform.gatewayEvent.delete("/v1/personalisation/activity/pages", {
          headers: {
            "requesting-service-user-id": mockRequestingServiceUserId,
          },
          query: { all: "maybe" },
        }),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 400 });
    });
  });
});
