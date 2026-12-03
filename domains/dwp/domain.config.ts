import { domain } from "@flex/sdk";

import {
  AwardAggregatorResponseSchema,
  AwardDetailsResponseSchema,
  CAPIClaimsResponseSchema,
  CitizenPreferenceResponseSchema,
  CoreBioResponseSchema,
  NinoResponseSchema,
  PaymentsQueryResponseSchema,
  ResidencyResponseSchema,
} from "./src/schemas";

export const { config, route, routeContext } = domain({
  name: "dwp",
  environments: ["development", "staging"],
  common: {
    access: "isolated",
    function: { timeoutSeconds: 30 },
  },
  resources: {
    flexPrivateGatewayUrl: {
      type: "ssm",
      path: "/flex/apigw/private/gateway-url",
      scope: "stage",
    },
    encryptionKeyArn: { type: "kms", path: "/flex-secret/encryption-key" },
  },
  integrations: {},
  routes: {
    v1: {
      "/payment-data-aggregator/award-aggregator": {
        GET: {
          public: {
            name: "award-aggregator",
            integrations: [],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: AwardAggregatorResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/award-details": {
        GET: {
          public: {
            name: "award-details",
            integrations: [],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: AwardDetailsResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/payments-query": {
        GET: {
          public: {
            name: "payments-query",
            integrations: [],
            resources: ["flexPrivateGatewayUrl", "encryptionKeyArn"],
            response: PaymentsQueryResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/capi-claims": {
        GET: {
          public: {
            name: "capi-claims",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: CAPIClaimsResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/core-bio": {
        GET: {
          public: {
            name: "core-bio",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: CoreBioResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/residency": {
        GET: {
          public: {
            name: "residency",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: ResidencyResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/citizen-preference": {
        GET: {
          public: {
            name: "citizen-preference",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: CitizenPreferenceResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/nino": {
        GET: {
          public: {
            name: "nino",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: NinoResponseSchema,
          },
        },
      },
    },
  },
});
