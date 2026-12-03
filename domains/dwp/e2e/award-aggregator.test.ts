import { config } from "@domain";
import { isDomainDeployed, isRouteDeployed } from "@flex/sdk";
import { it } from "@flex/testing/e2e";
import { describe, expect } from "vitest";

describe.runIf(isDomainDeployed(config))(
  "Personalisation domain: searches",
  () => {
    describe.runIf(isRouteDeployed(config, "GET /v1/payment-data-aggregator/award-aggregator"))(
      "GET",
      () => {
        const endpoint = "/v1/payment-data-aggregator/award-aggregator";

        it("get returns 200 with found aggregated awards", async ({
                                                                cloudfront,
                                                                udpUser: _,
                                                                authHeader,
                                                              }) => {
          const result = await cloudfront.client.get(endpoint, {
            headers: authHeader,
          });

          expect(result.status).toBe(200);
          expect(result.body).toBeDefined();
        });

        it("get returns 401 when no auth is provided", async ({
                                                                cloudfront,
                                                              }) => {
          const result = await cloudfront.client.get(endpoint, {});

          expect(result.status).toBe(401);
        });
      },
    );
  },
);
