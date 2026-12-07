import { domain } from "@flex/sdk";

import {
  AwardAggregatorResponseSchema,
  AwardDetailsResponseSchema,
  CAPIClaimsResponseSchema,
  PaymentsQueryResponseSchema,
} from "./src/schemas";

export const { config, route, routeContext } = domain({
  name: "dwp",
  environments: ["development", "staging"],
  common: {
    access: "isolated",
    function: { timeoutSeconds: 30 },
  },
  resources: {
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
            resources: ["encryptionKeyArn"],
            response: AwardAggregatorResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/award-details": {
        GET: {
          public: {
            name: "award-details",
            integrations: [],
            resources: ["encryptionKeyArn"],
            response: AwardDetailsResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/payments-query": {
        GET: {
          public: {
            name: "payments-query",
            integrations: [],
            resources: ["encryptionKeyArn"],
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
    },
  },
});
