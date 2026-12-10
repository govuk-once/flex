import { it, token } from "@flex/testing";
import {
  linkingId,
  serviceIdentityLink,
  session,
  userId,
} from "@tests/fixtures";
import { describe, expect } from "vitest";

import { handler } from "./get";

describe("GET /v1/customer/licence", () => {
  const endpoint = "/customer/licence";

  const baseLicence = {
    licenceType: "Full",
    drivingLicenceNumber: "SMITH999999AB9YZ",
    driverTitle: "Mr",
    driverFirstNames: "JOHN",
    driverLastName: "SMITH",
    licenceStatus: "Valid",
    entitlements: [
      {
        categoryCode: "B",
        categoryType: "Full",
        categoryStatus: "Valid",
      },
    ],
  };

  it.for([
    {
      scenario: "both status qualifier fields",
      fields: {
        statusQualifier: "Short period disqualification",
        disqualifiedUntil: "2030-06-30",
      },
    },
    {
      scenario: "only the status qualifier",
      fields: { statusQualifier: "Short period disqualification" },
    },
    {
      scenario: "only the disqualified until date",
      fields: { disqualifiedUntil: "2030-06-30" },
    },
    {
      scenario: "neither status qualifier field",
      fields: {},
    },
    {
      scenario: "null status qualifier fields",
      fields: { statusQualifier: null, disqualifiedUntil: null },
    },
    {
      // Shape seen from DVLA's test environment: the end date has passed but
      // the licence stays disqualified until the driver passes a test
      scenario: "a disqualification until test passed with a past end date",
      fields: {
        licenceType: "Provisional",
        licenceStatus: "Disqualified",
        statusQualifier: "Until test passed",
        disqualifiedUntil: "2006-07-14",
        entitlements: [
          {
            categoryCode: "B",
            categoryType: "Provisional",
            categoryStatus: "Disqualified until Test Pass",
          },
        ],
      },
    },
  ])(
    "returns 200 with the customer driving licence details when DVLA return $scenario",
    async ({ fields }, { http, sdk }) => {
      const mockLicenceResponse = {
        customerDrivingLicence: { ...baseLicence, ...fields },
      };

      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(200, serviceIdentityLink);

      http.gateway("dvla").get("/authenticate").reply(200, session);

      http
        .gateway("dvla")
        .get("/customer/licence", {
          headers: { auth: token },
          query: { linkingId },
        })
        .reply(200, mockLicenceResponse);

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(200);
      expect(JSON.parse(result.body)).toStrictEqual(mockLicenceResponse);
    },
  );

  it.for([
    {
      scenario: "a status qualifier outside the DVLA spec",
      fields: { statusQualifier: "Disqualified until Test Pass" },
    },
    {
      scenario: "a disqualified until value that is not a date",
      fields: { disqualifiedUntil: "30/06/2030" },
    },
  ])(
    "returns 502 when DVLA return $scenario",
    async ({ fields }, { http, sdk }) => {
      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(200, serviceIdentityLink);

      http.gateway("dvla").get("/authenticate").reply(200, session);

      http
        .gateway("dvla")
        .get("/customer/licence", {
          headers: { auth: token },
          query: { linkingId },
        })
        .reply(200, { customerDrivingLicence: { ...baseLicence, ...fields } });

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(502);
    },
  );

  it.for([
    {
      reason: "cannot find the link",
      upstream: 404,
      expected: 404,
    },
    {
      reason: "fails unexpectedly",
      upstream: 500,
      expected: 502,
    },
  ])(
    "returns $expected when the UDP get identity link integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      http.gateway("dvla").get("/authenticate").reply(200, session);

      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(upstream);

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([
    {
      reason: "fails unexpectedly",
      upstream: 500,
      expected: 502,
    },
  ])(
    "returns $expected when the DVLA authenticate integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(200, serviceIdentityLink);

      http.gateway("dvla").get("/authenticate").reply(upstream);

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([
    {
      reason: "returns a bad request",
      upstream: 400,
      expected: 400,
    },
    {
      reason: "cannot find the link",
      upstream: 404,
      expected: 404,
    },
    {
      reason: "is rate limited",
      upstream: 429,
      expected: 429,
    },
    {
      reason: "fails unexpectedly",
      upstream: 500,
      expected: 502,
    },
  ])(
    "returns $expected when the DVLA get customer licence integration $reason",
    async ({ upstream, expected }, { http, sdk }) => {
      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(200, serviceIdentityLink);

      http.gateway("dvla").get("/authenticate").reply(200, session);

      http
        .gateway("dvla")
        .get("/customer/licence", {
          headers: { auth: token },
          query: { linkingId },
        })
        .reply(upstream);

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);
    },
  );

  it.for([
    {
      reason: "cannot find the customer (GUK-404-02)",
      upstream: 404,
      expected: 404,
      upstreamBody: {
        error: {
          errors: [{ code: "GUK-404-02", title: "Customer not found" }],
        },
      },
      expectedProviderCode: "GUK-404-02",
      expectedMessage: "Customer not found",
    },
    {
      reason: "cannot find the link (GUK-404-04)",
      upstream: 404,
      expected: 404,
      upstreamBody: {
        error: {
          errors: [{ code: "GUK-404-04", title: "Driving Licence not found" }],
        },
      },
      expectedProviderCode: "GUK-404-04",
      expectedMessage: "Driving Licence not found",
    },
    {
      reason: "cannot find the link (GUK-404-05)",
      upstream: 404,
      expected: 404,
      upstreamBody: {
        error: {
          errors: [{ code: "GUK-404-05", title: "Resource not found" }],
        },
      },
      expectedProviderCode: "GUK-404-05",
      expectedMessage: "Resource not found",
    },
    {
      reason: "cannot find the licence in the Drivers service (GUK-404-06)",
      upstream: 404,
      expected: 404,
      upstreamBody: {
        error: {
          errors: [
            {
              code: "GUK-404-06",
              title: "Driving licence not found in Drivers service",
            },
          ],
        },
      },
      expectedProviderCode: "GUK-404-06",
      expectedMessage: "Driving licence not found in Drivers service",
    },
  ])(
    "returns $expected with the DVLA provider code when the get customer licence integration $reason",
    async (
      {
        upstream,
        expected,
        upstreamBody,
        expectedProviderCode,
        expectedMessage,
      },
      { http, sdk },
    ) => {
      http
        .domain("udp")
        .get("/identity/dvla", { headers: { "User-Id": userId } })
        .reply(200, serviceIdentityLink);

      http.gateway("dvla").get("/authenticate").reply(200, session);

      http
        .gateway("dvla")
        .get("/customer/licence", {
          headers: { auth: token },
          query: { linkingId },
        })
        .reply(upstream, upstreamBody);

      const result = await handler(
        sdk.event.get(endpoint, { auth: userId }),
        sdk.context(),
      );

      expect(result.statusCode).toBe(expected);

      const body = JSON.parse(result.body) as Record<string, string>;

      expect(body.code).toBe(expectedProviderCode);
      expect(body.message).toBe(expectedMessage);
    },
  );
});
