import { it } from "@flex/testing";
import { userId } from "@tests/fixtures";
import { describe, expect } from "vitest";

import { handler } from "./delete";

describe("DELETE /v1/activity/pages", () => {
  const endpoint = "/activity/pages";
  const gatewayEndpoint = `/personalisation${endpoint}`;
  const headers = { "requesting-service-user-id": userId };

  it("returns 204 when the given pages are deleted", async ({ http, sdk }) => {
    const query = { ids: "abcd1234,dcba4321" };

    http.gateway("udp").delete(gatewayEndpoint, { headers, query }).reply(204);

    const result = await handler(
      sdk.event.delete(endpoint, { auth: userId, query }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(204);
  });

  it("returns 204 when all pages are deleted", async ({ http, sdk }) => {
    http
      .gateway("udp")
      .delete(gatewayEndpoint, { headers, query: { all: "true" } })
      .reply(204);

    const result = await handler(
      sdk.event.delete(endpoint, { auth: userId, query: { all: "true" } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(204);
  });

  it("deletes all pages when both ids and all=true are provided", async ({
    http,
    sdk,
  }) => {
    http
      .gateway("udp")
      .delete(gatewayEndpoint, { headers, query: { all: "true" } })
      .reply(204);

    const result = await handler(
      sdk.event.delete(endpoint, {
        auth: userId,
        query: { ids: "abcd1234", all: "true" },
      }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(204);
  });

  it.for<{ reason: string; query: Record<string, string> }>([
    { reason: "no ids or all flag are provided", query: {} },
    { reason: "ids is empty", query: { ids: "" } },
    { reason: "all is not a boolean", query: { all: "maybe" } },
  ])("returns 400 when $reason", async ({ query }, { sdk }) => {
    const result = await handler(
      sdk.event.delete(endpoint, { auth: userId, query }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(400);
  });

  it("returns 204 when UDP has nothing to delete", async ({ http, sdk }) => {
    http
      .gateway("udp")
      .delete(gatewayEndpoint, { headers, query: { all: "true" } })
      .reply(404);

    const result = await handler(
      sdk.event.delete(endpoint, { auth: userId, query: { all: "true" } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(204);
  });

  it("returns 502 when the UDP request fails", async ({ http, sdk }) => {
    http
      .gateway("udp")
      .delete(gatewayEndpoint, { headers, query: { ids: "abcd1234" } })
      .reply(500);

    const result = await handler(
      sdk.event.delete(endpoint, { auth: userId, query: { ids: "abcd1234" } }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });
});
