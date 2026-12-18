import { domain } from "@flex/sdk";

import {
  AwardAggregatorResponseSchema,
  AwardDetailsResponseSchema,
  BankValidationRequestSchema,
  BenefitTypeResponseSchema,
  BenefitTypeSchema,
  CAPIClaimsResponseSchema,
  CitizenPreferenceResponseSchema,
  CoreBioResponseSchema,
  GuidResponseSchema,
  JSAPSNotesResponseSchema,
  NationalityResponseSchema,
  NinoResponseSchema,
  PaymentsQueryResponseSchema,
  RelationshipsResponseSchema,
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
      "/payment-data-aggregator/payments-query/:scenario": {
        GET: {
          public: {
            name: "payments-query-scenario",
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
            body: BankValidationRequestSchema,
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
      "/personal-data-aggregator/guid": {
        GET: {
          public: {
            name: "guid",
            integrations: [],
            resources: [],
            response: GuidResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/relationship": {
        GET: {
          public: {
            name: "relationship",
            integrations: [],
            resources: [],
            response: RelationshipsResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/nationality": {
        GET: {
          public: {
            name: "nationality",
            integrations: [],
            resources: [],
            response: NationalityResponseSchema,
          },
        },
      },
      "/personal-data-aggregator/jsaps-notes": {
        GET: {
          public: {
            name: "jsaps-notes",
            integrations: [],
            resources: [],
            response: JSAPSNotesResponseSchema,
          },
        },
      },
      "/reference-data/benefit-types": {
        GET: {
          public: {
            name: "benefit-types",
            integrations: [],
            resources: [],
            response: BenefitTypeResponseSchema,
          },
        },
      },
      "/reference-data/benefit-types/:code": {
        GET: {
          public: {
            name: "benefit-type",
            integrations: [],
            resources: [],
            response: BenefitTypeSchema,
          },
        },
      },
    },
  },
});
