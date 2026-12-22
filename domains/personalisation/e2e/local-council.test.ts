import { config } from "@domain";
import { isDomainDeployed, isRouteDeployed } from "@flex/sdk";
import { it } from "@flex/testing/e2e";
import { LocalAuthority } from "@schemas/local-authority";
import { describe, expect } from "vitest";

describe.runIf(isDomainDeployed(config))(
  "Personalisation domain: local council",
  () => {
    describe.runIf(
      isRouteDeployed(config, "POST /v1/preferences/local-council"),
    )("POST /personalisation/v1/preferences/local-council", () => {
      const endpoint = `/personalisation/v1/preferences/local-council`;

      const dales: LocalAuthority = {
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

      const bristol: LocalAuthority = {
        localAuthority: {
          name: "Bristol City Council",
          homepageUrl: "https://www.bristol.gov.uk/",
          tier: "unitary",
          slug: "bristol",
        },
      };

      // Scenario 1 (contract: 204 with empty body, not 200 with a body)
      it("returns 204 when storing a local authority for a user with none", async ({
        cloudfront,
        udpUser: _,
        authHeader,
      }) => {
        const result = await cloudfront.client.post(endpoint, {
          headers: authHeader,
          body: dales,
        });

        expect(result.status).toBe(204);
      });

      // Scenario 3
      it("replaces the existing local authority", async ({
        cloudfront,
        udpUser: _,
        authHeader,
      }) => {
        await cloudfront.client.post(endpoint, {
          headers: authHeader,
          body: dales,
        });

        const result = await cloudfront.client.post(endpoint, {
          headers: authHeader,
          body: bristol,
        });

        expect(result.status).toBe(204);
      });

      // Error Scenario 4
      it("returns 400 when the body does not match the schema", async ({
        cloudfront,
        udpUser: _,
        authHeader,
      }) => {
        const result = await cloudfront.client.post(endpoint, {
          headers: authHeader,
          body: {
            localAuthority: { ...dales.localAuthority, slug: "Bad Slug" },
          },
        });

        expect(result.status).toBe(400);
      });

      it("returns 400 when the tier is unknown", async ({
        cloudfront,
        udpUser: _,
        authHeader,
      }) => {
        const result = await cloudfront.client.post(endpoint, {
          headers: authHeader,
          body: {
            localAuthority: { ...bristol.localAuthority, tier: "parish" },
          },
        });

        expect(result.status).toBe(400);
      });

      it("returns 401 when no auth is provided", async ({ cloudfront }) => {
        const result = await cloudfront.client.post(endpoint, {
          body: dales,
        });

        expect(result.status).toBe(401);
      });
    });
  },
);
