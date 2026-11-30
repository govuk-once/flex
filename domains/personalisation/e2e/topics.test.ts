import { config } from "@domain";
import { isDomainDeployed, isRouteDeployed } from "@flex/sdk";
import { it } from "@flex/testing/e2e";
import {
  GetSelectedTopicsResponse,
  UpdateSelectedTopicsRequest,
  UpdateSelectedTopicsResponse,
} from "@schemas/topic";
import { describe, expect } from "vitest";

describe.runIf(isDomainDeployed(config))(
  "Personalisation domain: topics",
  () => {
    describe("/personalisation/v1/preferences/topics", () => {
      const endpoint = "/personalisation/v1/preferences/topics";

      describe.runIf(isRouteDeployed(config, "GET /v1/preferences/topics"))(
        "GET",
        () => {
          it("returns 200 with selected topics", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const requestTopics = {
              topics: {
                selectedTopics: [
                  { id: "topic-1", title: "Topic One" },
                  { id: "topic-2", title: "Topic Two" },
                ],
              },
            };

            await cloudfront.client.patch(endpoint, {
              headers: authHeader,
              body: requestTopics,
            });

            const result =
              await cloudfront.client.get<GetSelectedTopicsResponse>(endpoint, {
                headers: authHeader,
              });

            expect(result.status).toBe(200);
            expect(result.body).toStrictEqual(requestTopics);
          });

          it("returns 401 when no auth is provided", async ({ cloudfront }) => {
            const result = await cloudfront.client.get(endpoint);

            expect(result.status).toBe(401);
          });
        },
      );

      describe.runIf(isRouteDeployed(config, "PATCH /v1/preferences/topics"))(
        "PATCH",
        () => {
          it("returns 204 with updated selected topics", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const requestTopics = {
              topics: {
                selectedTopics: [
                  { id: "topic-1", title: "Topic One" },
                  { id: "topic-2", title: "Topic Two" },
                ],
              },
            };

            const result = await cloudfront.client.patch<
              UpdateSelectedTopicsRequest,
              UpdateSelectedTopicsResponse
            >(endpoint, {
              headers: authHeader,
              body: requestTopics,
            });

            expect(result.status).toBe(204);
          });

          it("returns 204 with cleared selected topics", async ({
            cloudfront,
            udpUser: _,
            authHeader,
          }) => {
            const requestTopics = {
              topics: {
                selectedTopics: [],
              },
            };

            const result = await cloudfront.client.patch<
              UpdateSelectedTopicsRequest,
              UpdateSelectedTopicsResponse
            >(endpoint, {
              headers: authHeader,
              body: requestTopics,
            });

            expect(result.status).toBe(204);
          });

          it("returns 401 when no auth is provided", async ({ cloudfront }) => {
            const requestTopics = {
              topics: {
                selectedTopics: [],
              },
            };

            const result = await cloudfront.client.patch<
              UpdateSelectedTopicsRequest,
              UpdateSelectedTopicsResponse
            >(endpoint, {
              body: requestTopics,
            });

            expect(result.status).toBe(401);
          });

          it.for([
            {
              body: {
                topics: {
                  selectedTopics: [{ id: 1234, title: "Topic with number ID" }],
                },
              },
              reason: "topic ID is not a string",
            },
            {
              body: {
                topics: {
                  selectedTopics: [{ id: "", title: "Empty string" }],
                },
              },
              reason: "topic ID is empty string",
            },
            { body: {}, reason: "is empty" },
          ])(
            "rejects request when body $reason",
            async ({ body }, { cloudfront, authHeader }) => {
              const result = await cloudfront.client.patch(endpoint, {
                headers: authHeader,
                body,
              });

              expect(result.status).toBe(400);
            },
          );
        },
      );
    });
  },
);
