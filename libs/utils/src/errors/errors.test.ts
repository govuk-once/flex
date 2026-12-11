import { describe, expect, it } from "vitest";
import type { ZodError } from "zod";
import { z } from "zod";

import {
  HeaderValidationError,
  QueryParametersParseError,
  RequestBodyParseError,
} from ".";

describe("errors", () => {
  describe("HeaderValidationError", () => {
    it("has statusCode 400 with comma-separated list of missing headers", () => {
      const error = new HeaderValidationError(["test-header"]);

      expect(error).toBeInstanceOf(Error);
      expect(error.statusCode).toBe(400);
      expect(error.name).toBe("HeaderValidationError");
      expect(error.message).toBe("Missing headers: test-header");
      expect(error.headers).toStrictEqual(["test-header"]);
    });
  });

  describe("RequestBodyParseError", () => {
    it("has statusCode 400 with custom message", () => {
      const error = new RequestBodyParseError("Failed to parse request body");

      expect(error).toBeInstanceOf(Error);
      expect(error.statusCode).toBe(400);
      expect(error.name).toBe("RequestBodyParseError");
      expect(error.message).toBe("Failed to parse request body");
    });

    it("reports a JSON syntax error as a malformed body without fields", () => {
      const error = new RequestBodyParseError(
        "Invalid request body",
        new SyntaxError("Unexpected token"),
      );

      expect(error.reason).toBe("malformed");
      expect(error.fields).toStrictEqual([]);
    });

    it("reports a schema failure as an invalid body with each failing field named once", () => {
      const { error: cause } = z
        .object({
          name: z.string().min(3).startsWith("a"),
          address: z.object({ postcode: z.string() }),
        })
        .safeParse({ name: "b", address: {} });

      const error = new RequestBodyParseError("Invalid request body", cause);

      expect(error.reason).toBe("invalid");
      expect(error.fields).toStrictEqual(["name", "address.postcode"]);
    });

    it("reports a schema that throws as an invalid body without fields", () => {
      const error = new RequestBodyParseError(
        "Invalid request body",
        new Error("thrown by a transform"),
      );

      expect(error.reason).toBe("invalid");
      expect(error.fields).toStrictEqual([]);
    });
  });

  describe("QueryParametersParseError", () => {
    it("has statusCode 400 with formatted field errors", () => {
      const error = new QueryParametersParseError({
        issues: [{ path: ["fieldName"], message: "Required" }],
      } as ZodError);

      expect(error).toBeInstanceOf(Error);
      expect(error.statusCode).toBe(400);
      expect(error.name).toBe("QueryParametersParseError");
      expect(error.message).toBe("Invalid query parameters");
      expect(error.errors).toStrictEqual([
        { field: "fieldName", message: "Required" },
      ]);
    });

    it("joins nested issues with dot notation", () => {
      const error = new QueryParametersParseError({
        issues: [{ path: ["field", "name"], message: "Required" }],
      } as ZodError);

      expect(error).toBeInstanceOf(Error);
      expect(error.statusCode).toBe(400);
      expect(error.name).toBe("QueryParametersParseError");
      expect(error.message).toBe("Invalid query parameters");
      expect(error.errors).toStrictEqual([
        { field: "field.name", message: "Required" },
      ]);
    });
  });
});
