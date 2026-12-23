import { it } from "@flex/testing";
import { localAuthority, userId } from "@tests/fixtures";
import { describe, expect } from "vitest";

import { handler } from "./post";

describe("POST /v1/preferences/local-council", () => {
  const endpoint = "/preferences/local-council";
  const gatewayPath = `/personalisation/preferences/local-council`;

  it("returns 204 when the local authority is saved", async ({ http, sdk }) => {
    http
      .gateway("udp")
      .post(gatewayPath, {
        headers: { "requesting-service-user-id": userId },
        body: localAuthority,
      })
      .reply(204);

    const result = await handler(
      sdk.event.post(endpoint, {
        auth: userId,
        body: localAuthority,
      }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(204);
    expect(result.body).toBe("");
  });

  it("returns 400 when the request body is invalid", async ({ sdk }) => {
    const result = await handler(
      sdk.event.post(endpoint, {
        auth: userId,
      }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(400);
  });

  it("returns 409 when UDP write timestamps are out-of-sequence", async ({
    http,
    sdk,
  }) => {
    http
      .gateway("udp")
      .post(gatewayPath, {
        headers: { "requesting-service-user-id": userId },
        body: localAuthority,
      })
      .reply(409);

    const result = await handler(
      sdk.event.post(endpoint, { auth: userId, body: localAuthority }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(409);
  });

  it("returns 502 when the UDP create local authority integration fails", async ({
    http,
    sdk,
  }) => {
    http
      .gateway("udp")
      .post(gatewayPath, {
        headers: { "requesting-service-user-id": userId },
        body: localAuthority,
      })
      .reply(500);

    const result = await handler(
      sdk.event.post(endpoint, {
        auth: userId,
        body: localAuthority,
      }),
      sdk.context(),
    );

    expect(result.statusCode).toBe(502);
  });
});
