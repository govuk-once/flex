import type { HttpFixture } from "@flex/testing";
import { it, publicJWKS, validJwt } from "@flex/testing";
import { describe, expect, vi } from "vitest";

import { handler } from "./gateway";

const mockJwt = validJwt;
const mockPublicJwks = publicJWKS;
const mockLinkingId = "test-linking-id";
const mockToken = {
  "id-token": "mock-jwt-token",
  apiKeyExpiry: "2030-01-01T00:00:00Z", // pragma: allowlist secret
  passwordExpiry: "2030-01-01T00:00:00Z", // pragma: allowlist secret
};
const mockSecretArn =
  "arn:aws:secretsmanager:eu-west-2:123456789012:secret:dvla-consumer";

const mockConsumerConfig = {
  apiKey: "test-api-key", // pragma: allowlist secret
  apiUrl: "https://dvla-api.example.com",
  apiUsername: "test-api-username",
  apiPassword: "test-api-password", // pragma: allowlist secret
  wellKnownJwkUrl: "https://dvla-jwks-api.example.com",
};

const mockAuthHeaders = {
  Authorization: mockJwt,
  "X-API-KEY": mockConsumerConfig.apiKey, // pragma: allowlist secret
};

const stubConsumerConfig = (http: HttpFixture) =>
  http
    .url("https://secretsmanager.eu-west-2.amazonaws.com")
    .post("/")
    .reply(200, {
      ARN: mockSecretArn,
      Name: "dvla-consumer",
      SecretString: JSON.stringify(mockConsumerConfig),
    });

describe("DVLA Service Gateway", () => {
  it.beforeEach(({ env }) => {
    env.set({ FLEX_DVLA_CONSUMER_CONFIG_SECRET_ARN: mockSecretArn });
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
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(500);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(502, {
          body: { message: "DVLA upstream service unavailable" },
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
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(404, { key: "value" });

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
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
        platform.gatewayEvent.get("/v1/customer/licence", {
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(400, {
          body: { message: "Missing headers: auth", headers: ["auth"] },
        }),
      );
    });

    it("returns 400 when a required query parameter is missing", async ({
      platform,
    }) => {
      const result = await handler(
        platform.gatewayEvent.get("/v1/customer/licence", {
          headers: { auth: mockJwt },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(400, {
          body: {
            message: "Invalid query parameters",
            errors: [
              {
                field: "linkingId",
                message: "Invalid input: expected string, received undefined",
              },
            ],
          },
        }),
      );
    });
  });

  describe("GET /v1/authenticate", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns an auth token using the provided credentials", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(200, mockToken);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockToken }),
      );
    });
  });

  describe("GET /v1/customer/licence", () => {
    const mockCustomerLicence = {
      driver: { lastName: "DOE" },
      licence: { status: "Valid" },
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it.for([
      {
        scenario: "both status qualifier fields",
        fields: {
          statusQualifier: "Short period disqualification",
          disqualifiedUntil: "2030-06-30",
        },
      },
      {
        scenario: "neither status qualifier field",
        fields: {},
      },
    ])(
      "returns the customer driving licence with $scenario",
      async ({ fields }, { http, platform }) => {
        const mockLicence = { ...mockCustomerLicence, ...fields };

        http
          .url(mockConsumerConfig.apiUrl)
          .post("/govuk-app-service/v1/retrieve-customer-driving-licence", {
            headers: mockAuthHeaders,
            body: { linkingId: mockLinkingId },
          })
          .reply(200, mockLicence);

        const result = await handler(
          platform.gatewayEvent.get("/v1/customer/licence", {
            headers: { auth: mockJwt },
            query: { linkingId: mockLinkingId },
          }),
          platform.context(),
        );

        expect(result).toStrictEqual(
          platform.gatewayResult(200, { body: mockLicence }),
        );
      },
    );
  });

  describe("GET /v1/customer/vehicles", () => {
    const mockCustomerVehicles = {
      customerVehicles: [],
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the customer vehicles list", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/find-customer-vehicles", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId },
        })
        .reply(200, mockCustomerVehicles);

      const result = await handler(
        platform.gatewayEvent.get("/v1/customer/vehicles", {
          headers: { auth: mockJwt },
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockCustomerVehicles }),
      );
    });
  });

  describe("GET /v1/customer/vehicle/:id", () => {
    const mockVehicleId = "test-customer-vehicle-id";
    const mockCustomerVehicle = {
      customerVehicleDetails: { vehicleId: mockVehicleId, make: "FORD" },
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the customer vehicle information for the given ID", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/retrieve-customer-vehicle-by-vehicle-id", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId, vehicleId: mockVehicleId },
        })
        .reply(200, mockCustomerVehicle);

      const result = await handler(
        platform.gatewayEvent.get(`/v1/customer/vehicle/${mockVehicleId}`, {
          headers: { auth: mockJwt },
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockCustomerVehicle }),
      );
    });
  });

  describe("GET /v1/vehicle-enquiry/:id", () => {
    const mockRegistrationNumber = "test-registration-number-id";
    const mockVehicleEnquiry = {
      registrationNumber: mockRegistrationNumber,
      taxStatus: "Taxed",
      motStatus: "Valid",
      make: "FORD",
      colour: "BLUE",
      fuelType: "PETROL",
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the vehicle information for the given ID", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/retrieve-vehicle-by-vrn", {
          headers: mockAuthHeaders,
          body: { registrationNumber: mockRegistrationNumber },
        })
        .reply(200, mockVehicleEnquiry);

      const result = await handler(
        platform.gatewayEvent.get(
          `/v1/vehicle-enquiry/${mockRegistrationNumber}`,
          { headers: { auth: mockJwt } },
        ),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockVehicleEnquiry }),
      );
    });
  });

  describe("GET /v1/well-known-jwks", () => {
    it("returns the public JWKS then caches for subsequent requests", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.wellKnownJwkUrl)
        .get("/.well-known/jwks.json")
        .reply(200, mockPublicJwks);

      const event = platform.gatewayEvent.get("/v1/well-known-jwks");
      const context = platform.context();

      const firstResult = await handler(event, context);
      const secondResult = await handler(event, context);

      const { JwkSetSchema } = await import("./schemas/domain/wellKnownJwk");

      expect(firstResult).toStrictEqual(
        platform.gatewayResult(200, {
          body: JwkSetSchema.parse(mockPublicJwks),
        }),
      );
      expect(secondResult).toStrictEqual(firstResult);
    });

    it("accepts elliptic curve keys alongside RSA keys", async ({
      http,
      platform,
    }) => {
      // Start past any JWKS cached by earlier tests
      const clock = vi
        .spyOn(Date, "now")
        .mockReturnValue(Date.now() + 100 * 60 * 60 * 1000);

      const mixedJwks = {
        keys: [
          ...mockPublicJwks.keys,
          // Not a secret, so it's allowlisted for detect-secrets. x and y are the
          // public half of a P-256 key (the private part would be "d", which
          // isn't here). They're copied from the published example key in
          // RFC 7515, appendix A.3, so the key isn't ours or DVLA's and
          // protects nothing.
          {
            kty: "EC",
            crv: "P-256",
            x: "f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU", // pragma: allowlist secret
            y: "x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0", // pragma: allowlist secret
            use: "enc",
            alg: "ECDH-ES+A256KW",
            kid: "dvla-ec-enc",
          },
        ],
      };

      stubConsumerConfig(http);
      http
        .url(mockConsumerConfig.wellKnownJwkUrl)
        .get("/.well-known/jwks.json")
        .reply(200, mixedJwks);

      const result = await handler(
        platform.gatewayEvent.get("/v1/well-known-jwks"),
        platform.context(),
      );

      clock.mockRestore();

      const { JwkSetSchema } = await import("./schemas/domain/wellKnownJwk");

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: JwkSetSchema.parse(mixedJwks) }),
      );
    });

    it("refetches the JWKS once the cache is an hour old", async ({
      http,
      platform,
    }) => {
      const ttl = 60 * 60 * 1000;
      // Start well past any JWKS cached by earlier tests
      const start = Date.now() + 1000 * ttl;
      const clock = vi.spyOn(Date, "now").mockReturnValue(start);

      const rotatedJwks = {
        keys: [{ ...mockPublicJwks.keys[0], kid: "rotated-key" }],
      };

      // The secret cache also reads the clock, so each jump refetches it
      stubConsumerConfig(http);
      stubConsumerConfig(http);
      stubConsumerConfig(http);
      http
        .url(mockConsumerConfig.wellKnownJwkUrl)
        .get("/.well-known/jwks.json")
        .reply(200, mockPublicJwks)
        .reply(200, rotatedJwks);

      const event = platform.gatewayEvent.get("/v1/well-known-jwks");
      const context = platform.context();
      const { JwkSetSchema } = await import("./schemas/domain/wellKnownJwk");

      const first = await handler(event, context);

      clock.mockReturnValue(start + ttl - 1);
      const cached = await handler(event, context);

      clock.mockReturnValue(start + ttl);
      const refetched = await handler(event, context);

      clock.mockRestore();

      expect(cached).toStrictEqual(first);
      expect(refetched).toStrictEqual(
        platform.gatewayResult(200, { body: JwkSetSchema.parse(rotatedJwks) }),
      );
    });

    it("keeps serving the cached JWKS when a refetch fails", async ({
      http,
      platform,
    }) => {
      const ttl = 60 * 60 * 1000;
      // Start well past any JWKS cached by earlier tests
      const start = Date.now() + 2000 * ttl;
      const clock = vi.spyOn(Date, "now").mockReturnValue(start);

      // The secret cache also reads the clock, so each jump refetches it
      stubConsumerConfig(http);
      stubConsumerConfig(http);
      stubConsumerConfig(http);
      http
        .url(mockConsumerConfig.wellKnownJwkUrl)
        .get("/.well-known/jwks.json")
        .reply(200, mockPublicJwks)
        .reply(503)
        .reply(503);

      const event = platform.gatewayEvent.get("/v1/well-known-jwks");
      const context = platform.context();

      const first = await handler(event, context);

      clock.mockReturnValue(start + ttl);
      const duringOutage = await handler(event, context);

      // The failed refetch isn't cached, so the next request tries again
      clock.mockReturnValue(start + ttl + 1);
      const stillDuringOutage = await handler(event, context);

      clock.mockRestore();

      const { JwkSetSchema } = await import("./schemas/domain/wellKnownJwk");

      expect(first).toStrictEqual(
        platform.gatewayResult(200, {
          body: JwkSetSchema.parse(mockPublicJwks),
        }),
      );
      expect(duringOutage).toStrictEqual(first);
      expect(stillDuringOutage).toStrictEqual(first);
    });
  });

  describe("POST /v1/share-code", () => {
    const mockCreatedShareCode = {
      linkingId: mockLinkingId,
      shareCode: {
        state: "valid",
        tokenId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        token: "B2CDFGHJ",
        drivingLicenceNumber: "SMITH952052S99ABC",
        driverId: "f47ac10b-58cc-4372-a567-0e02b2c3d480",
        documentReference: "REF12345",
        created: "2026-05-01T10:00:00Z",
        expiry: "2026-05-22T10:00:00Z",
        status: "active",
        cancelled: "2026-05-22T10:00:00Z",
      },
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns the created share code", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/create-driving-licence-share-code", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId },
        })
        .reply(201, mockCreatedShareCode);

      const result = await handler(
        platform.gatewayEvent.post("/v1/share-code", {
          headers: { auth: mockJwt },
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(201, { body: mockCreatedShareCode }),
      );
    });
  });

  describe("POST /v1/share-code/:id/cancel", () => {
    const mockTokenId = "test-token-id";
    const mockCancelledShareCode = {
      linkingId: mockLinkingId,
      shareCode: {
        state: "cancelled",
        tokenId: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        token: "B2CDFGHJ",
        drivingLicenceNumber: "SMITH952052S99ABC",
        driverId: "f47ac10b-58cc-4372-a567-0e02b2c3d480",
        documentReference: "REF12345",
        created: "2026-05-01T10:00:00Z",
        expiry: "2026-05-22T10:00:00Z",
        status: "active",
        cancelled: "2026-05-22T10:00:00Z",
      },
    };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns cancelled share code", async ({ http, platform }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/cancel-driving-licence-share-code", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId, tokenId: mockTokenId },
        })
        .reply(201, mockCancelledShareCode);

      const result = await handler(
        platform.gatewayEvent.post(`/v1/share-code/${mockTokenId}/cancel`, {
          headers: { auth: mockJwt },
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(201, { body: mockCancelledShareCode }),
      );
    });
  });

  describe("POST /v1/test-notification/:id", () => {
    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("returns a success response and triggers a test notification for the given ID", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/test-notification", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId },
        })
        .reply(200);

      const result = await handler(
        platform.gatewayEvent.post(`/v1/test-notification/${mockLinkingId}`, {
          headers: { auth: mockJwt },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(platform.gatewayResult(200));
    });
  });

  describe("POST /v1/unlink-user/:id", () => {
    const mockServiceId = "test-service-id";
    const mockUnlinkedUser = { success: true };

    it.beforeEach(({ http }) => {
      stubConsumerConfig(http);
    });

    it("unlinks user for the given ID and returns the unlinked user", async ({
      http,
      platform,
    }) => {
      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/unlink-customer", {
          headers: mockAuthHeaders,
          body: { linkingId: mockServiceId },
        })
        .reply(200, mockUnlinkedUser);

      const result = await handler(
        platform.gatewayEvent.post(`/v1/unlink-user/${mockServiceId}`, {
          headers: { auth: mockJwt },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockUnlinkedUser }),
      );
    });
  });

  describe("Secret cache retry on auth failure", () => {
    it("clears cache and retries when DVLA returns 401", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(401)
        .reply(200, mockToken);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockToken }),
      );
    });

    it("clears cache and retries when DVLA returns 403", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(403)
        .reply(200, mockToken);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockToken }),
      );
    });

    it("returns the error when retry also fails", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(401)
        .reply(401);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 401 });
    });

    it("retries caller-auth route on 401 with fresh secret but preserves auth cache", async ({
      http,
      platform,
    }) => {
      stubConsumerConfig(http);
      stubConsumerConfig(http);

      const mockCustomerLicence = {
        driver: { lastName: "DOE" },
        licence: { status: "Valid" },
      };

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/govuk-app-service/v1/retrieve-customer-driving-licence", {
          headers: mockAuthHeaders,
          body: { linkingId: mockLinkingId },
        })
        .reply(401)
        .reply(200, mockCustomerLicence);

      const result = await handler(
        platform.gatewayEvent.get("/v1/customer/licence", {
          headers: { auth: mockJwt },
          query: { linkingId: mockLinkingId },
        }),
        platform.context(),
      );

      expect(result).toStrictEqual(
        platform.gatewayResult(200, { body: mockCustomerLicence }),
      );
    });

    it("does not retry on non-auth errors", async ({ http, platform }) => {
      stubConsumerConfig(http);

      http
        .url(mockConsumerConfig.apiUrl)
        .post("/thirdparty-access/v1/authenticate", {
          body: {
            userName: mockConsumerConfig.apiUsername,
            password: mockConsumerConfig.apiPassword, // pragma: allowlist secret
          },
        })
        .reply(404);

      const result = await handler(
        platform.gatewayEvent.get("/v1/authenticate"),
        platform.context(),
      );

      expect(result).toMatchObject({ statusCode: 404 });
    });
  });
});
