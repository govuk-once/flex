import { domain } from "@flex/sdk";
import { BankValidationSchema } from "@schemas/bank-validation-post";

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
  resources: {},
  integrations: {},
  routes: {
    v1: {
      "/payment-data-aggregator/award-aggregator": {
        GET: {
          public: {
            name: "award-aggregator",
            integrations: [],
            resources: [],
            response: AwardAggregatorResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/award-details": {
        GET: {
          public: {
            name: "award-details",
            integrations: [],
            resources: [],
            response: AwardDetailsResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/payments-query": {
        GET: {
          public: {
            name: "payments-query",
            integrations: [],
            resources: [],
            response: PaymentsQueryResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/capi-claims": {
        GET: {
          public: {
            name: "capi-claims",
            integrations: [],
            resources: [],
            response: CAPIClaimsResponseSchema,
          },
        },
      },
      "/payment-data-aggregator/bank-validation": {
        POST: {
          public: {
            name: "bank-validation",
            integrations: [],
            resources: [],
            body: BankValidationSchema,
          },
        },
      },
      "/personal-data-aggregator/core-bio": {
        GET: {
          public: {
            name: "core-bio",
            integrations: [],
            resources: [],
            response: CoreBioResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/residency": {
        GET: {
          public: {
            name: "residency",
            integrations: [],
            resources: [],
            response: ResidencyResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/citizen-preference": {
        GET: {
          public: {
            name: "citizen-preference",
            integrations: [],
            resources: [],
            response: CitizenPreferenceResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/nino": {
        GET: {
          public: {
            name: "nino",
            integrations: [],
            resources: [],
            response: NinoResponseSchema,
          },
        },
      },
    },
  },
});
