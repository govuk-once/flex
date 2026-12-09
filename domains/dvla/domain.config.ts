import { domain } from "@flex/sdk";
import { GetServiceIdentityLinkResponseSchema } from "@flex/udp-domain";

import {
  CustomerVehicleSchema,
  CustomerVehiclesSchema,
  DriversLicenceSchema,
  JwkSetSchema,
  PaymentTokenQuerySchema,
  PaymentTokenSchema,
  SessionSchema,
  ShareCodeResponseSchema,
  ShareCodeWithoutIdSchema,
  VehicleSchema,
} from "./src/schemas";

export const { config, route, routeContext } = domain({
  name: "dvla",
  environments: ["development", "staging", "production"],
  common: {
    access: "private",
    function: { timeoutSeconds: 30 },
  },
  resources: {
    flexPrivateGatewayUrl: {
      type: "ssm",
      path: "/flex/apigw/private/gateway-url",
      scope: "stage",
    },
    encryptionKeyArn: { type: "kms", path: "/flex-secret/encryption-key" },
    /**
     * TODO: add `paymentTokenSigningKey` and `paymentTokenNonceKey` KMS
     * resources (and to the payment-token route) once the keys exist and the
     * platform can grant kms:Sign / kms:GenerateMac. Until then the route
     * uses dev keys on personal and PR stages.
     */
  },
  featureFlags: {
    /**
     * Personal and PR stages count as development for flags. Staging and
     * production return 404 until the payment token KMS keys exist, rather
     * than calling DVLA only to fail with a 500.
     */
    paymentTokenEnabled: {
      description: "Serve GET /v1/customer/payment-token",
      default: false,
      environments: ["development"],
    },
  },
  integrations: {
    dvlaUnlinkUser: {
      type: "gateway",
      target: "dvla",
      route: "POST /v1/unlink-user/*",
    },
    dvlaTestNotification: {
      type: "gateway",
      target: "dvla",
      route: "POST /v1/test-notification/*",
    },
    dvlaAuthenticate: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/authenticate",
      response: SessionSchema,
    },
    dvlaVehicleEnquiry: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/vehicle-enquiry/*",
      response: VehicleSchema,
    },
    dvlaGetWellKnownJwk: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/well-known-jwks",
      response: JwkSetSchema,
    },
    udpGetLinkingId: {
      type: "domain",
      target: "udp",
      route: "GET /v1/identity/*",
      response: GetServiceIdentityLinkResponseSchema,
    },
    dvlaPostShareCode: {
      type: "gateway",
      target: "dvla",
      route: "POST /v1/share-code",
      response: ShareCodeResponseSchema,
    },
    dvlaCancelShareCode: {
      type: "gateway",
      target: "dvla",
      route: "POST /v1/share-code/*",
      response: ShareCodeResponseSchema,
    },
    dvlaGetCustomerVehicle: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/customer/vehicle/*",
      response: CustomerVehicleSchema,
    },
    dvlaGetCustomerVehicles: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/customer/vehicles",
      response: CustomerVehiclesSchema,
    },
    dvlaGetCustomerLicence: {
      type: "gateway",
      target: "dvla",
      route: "GET /v1/customer/licence",
      response: DriversLicenceSchema,
    },
  },
  routes: {
    v1: {
      "/customer/licence": {
        GET: {
          public: {
            name: "get-customer-licence",
            integrations: [
              "dvlaAuthenticate",
              "dvlaGetCustomerLicence",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: DriversLicenceSchema,
          },
        },
      },
      "/customer/vehicle/:id": {
        GET: {
          public: {
            name: "get-customer-vehicle",
            integrations: [
              "dvlaAuthenticate",
              "dvlaGetCustomerVehicle",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: CustomerVehicleSchema,
          },
        },
      },
      "/customer/payment-token": {
        GET: {
          public: {
            name: "get-customer-payment-token",
            integrations: [
              "dvlaAuthenticate",
              "dvlaGetCustomerVehicles",
              "dvlaGetWellKnownJwk",
              "udpGetLinkingId",
            ],
            query: PaymentTokenQuerySchema,
            featureFlags: ["paymentTokenEnabled"],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: PaymentTokenSchema,
          },
        },
      },
      "/customer/vehicles": {
        GET: {
          public: {
            name: "get-customer-vehicles",
            integrations: [
              "dvlaAuthenticate",
              "dvlaGetCustomerVehicles",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: CustomerVehiclesSchema,
          },
        },
      },
      "/test-notification": {
        POST: {
          public: {
            name: "post-test-notification",
            integrations: [
              "dvlaAuthenticate",
              "dvlaTestNotification",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
          },
        },
      },
      "/vehicle-enquiry/:reg": {
        GET: {
          public: {
            name: "get-vehicle-enquiry",
            integrations: ["dvlaAuthenticate", "dvlaVehicleEnquiry"],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: VehicleSchema,
          },
        },
      },
      "/share-code": {
        POST: {
          public: {
            name: "post-share-code",
            integrations: [
              "dvlaAuthenticate",
              "dvlaPostShareCode",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: ShareCodeWithoutIdSchema,
          },
        },
      },
      "/share-code/:id/cancel": {
        POST: {
          public: {
            name: "cancel-share-code",
            integrations: [
              "dvlaAuthenticate",
              "dvlaCancelShareCode",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: ShareCodeWithoutIdSchema,
          },
        },
      },
      "/unlink": {
        POST: {
          private: {
            name: "unlink-user",
            integrations: [
              "dvlaAuthenticate",
              "dvlaUnlinkUser",
              "udpGetLinkingId",
            ],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            headers: {
              userId: { name: "User-Id", required: true },
            },
          },
        },
      },
    },
  },
});
