import { config } from "@domain";
import { isDomainDeployed, isRouteDeployed } from "@flex/sdk";
import { it } from "@flex/testing/e2e";
import { describe, expect } from "vitest";

describe.runIf(isDomainDeployed(config))(
  "Personalisation domain: pages",
  () => {
    describe("/personalisation/v1/activity/pages", () => {
      const endpoint = "/personalisation/v1/activity/pages";

      describe.runIf(isRouteDeployed(config, "GET /v1/activity/pages"))(
        "GET",
        () => {
          it("returns 200 with a list of visited pages", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const result = await cloudfront.client.get(endpoint, {
              headers: authHeader,
            });

            expect(result.status).toBe(200);
            expect(Array.isArray(result.body)).toBe(true);
          });

          it("returns 404 when the user does not exist in UDP", async ({
            cloudfront,
            unknownUserAuthHeader,
          }) => {
            const result = await cloudfront.client.get(endpoint, {
              headers: unknownUserAuthHeader,
            });

            expect(result.status).toBe(404);
            expect(JSON.stringify(result.body)).toContain("User not found");
          });

          it("returns 401 when no auth header is provided", async ({
            cloudfront,
          }) => {
            const result = await cloudfront.client.get(endpoint);

            expect(result.status).toBe(401);
          });
        },
      );

      describe.runIf(isRouteDeployed(config, "POST /v1/activity/pages"))(
        "POST",
        () => {
          it("returns 204 when the page is stored", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const page = {
              id: `e2e-${String(Date.now())}`,
              title: "E2E page",
              date: Math.floor(Date.now() / 1000),
              url: "https://www.gov.uk/e2e",
            };

            const postResult = await cloudfront.client.post(endpoint, {
              headers: authHeader,
              body: page,
            });

            expect(postResult.status).toBe(204);
          });

          it.for([
            { body: {}, reason: "is empty" },
            {
              body: { id: "x", title: "t", date: 1, url: "not-a-url" },
              reason: "has an invalid url",
            },
            {
              body: { id: "x", title: "t", date: 1.5, url: "https://gov.uk" },
              reason: "has a non-integer date",
            },
          ])(
            "rejects request when body $reason",
            async ({ body }, { cloudfront, authHeader }) => {
              const result = await cloudfront.client.post(endpoint, {
                headers: authHeader,
                body,
              });

              expect(result.status).toBe(400);
            },
          );

          it("returns 401 when no auth header is provided", async ({
            cloudfront,
          }) => {
            const result = await cloudfront.client.post(endpoint, {
              body: {
                id: "x",
                title: "t",
                date: 1,
                url: "https://www.gov.uk",
              },
            });

            expect(result.status).toBe(401);
          });
        },
      );

      describe.runIf(isRouteDeployed(config, "DELETE /v1/activity/pages"))(
        "DELETE",
        () => {
          const newPage = () => ({
            id: `e2e-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`,
            title: "E2E page",
            date: Math.floor(Date.now() / 1000),
            url: "https://www.gov.uk/e2e",
          });

          // UDP answers 404 "User not found" once the last page is deleted.
          const listIds = async (
            get: () => Promise<{
              status: number;
              body?: Array<{ id: string }>;
            }>,
          ) => {
            const { status, body } = await get();

            expect([200, 404]).toContain(status);

            return status === 200 ? (body ?? []).map(({ id }) => id) : [];
          };

          it("deletes the given pages and returns 204", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const page = newPage();

            await cloudfront.client.post(endpoint, {
              headers: authHeader,
              body: page,
            });

            const result = await cloudfront.client.delete(
              `${endpoint}?ids=${page.id}`,
              { headers: authHeader },
            );

            expect(result.status).toBe(204);
            expect(
              await listIds(() =>
                cloudfront.client.get(endpoint, { headers: authHeader }),
              ),
            ).not.toContain(page.id);
          });

          it("deletes all pages with ?all=true and returns 204", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            await cloudfront.client.post(endpoint, {
              headers: authHeader,
              body: newPage(),
            });

            const result = await cloudfront.client.delete(
              `${endpoint}?all=true`,
              { headers: authHeader },
            );

            expect(result.status).toBe(204);
            expect(
              await listIds(() =>
                cloudfront.client.get(endpoint, { headers: authHeader }),
              ),
            ).toHaveLength(0);
          });

          it("returns 204 when there are no pages to delete", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            await cloudfront.client.delete(`${endpoint}?all=true`, {
              headers: authHeader,
            });

            const result = await cloudfront.client.delete(
              `${endpoint}?all=true`,
              { headers: authHeader },
            );

            expect(result.status).toBe(204);
          });

          it.for([
            { path: endpoint, reason: "no ids or all flag" },
            { path: `${endpoint}?ids=`, reason: "an empty ids list" },
            { path: `${endpoint}?all=maybe`, reason: "an invalid all flag" },
          ])(
            "returns 400 with $reason",
            async ({ path }, { cloudfront, authHeader }) => {
              const result = await cloudfront.client.delete(path, {
                headers: authHeader,
              });

              expect(result.status).toBe(400);
            },
          );

          it("returns 401 when no auth header is provided", async ({
            cloudfront,
          }) => {
            const result = await cloudfront.client.delete(
              `${endpoint}?all=true`,
            );

            expect(result.status).toBe(401);
          });
        },
      );
    });
  },
);
