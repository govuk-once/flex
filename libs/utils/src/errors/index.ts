import type { ZodError } from "zod";

import { type ErrorDetail, zodIssuesToErrorDetails } from "./error-response";

export class HeaderValidationError extends Error {
  readonly statusCode = 400;
  readonly headers: readonly string[];

  constructor(headers: readonly string[]) {
    super(`Missing headers: ${headers.join(", ")}`);

    this.name = "HeaderValidationError";
    this.headers = headers;
  }
}

export type RequestBodyParseReason = "malformed" | "invalid";

export class RequestBodyParseError extends Error {
  readonly statusCode = 400;
  readonly reason: RequestBodyParseReason;
  readonly fields: readonly string[];

  constructor(message: string, cause?: unknown) {
    super(message);

    this.name = "RequestBodyParseError";
    this.reason = cause instanceof SyntaxError ? "malformed" : "invalid";
    this.fields = isZodError(cause)
      ? [...new Set(cause.issues.map(({ path }) => path.join(".")))]
      : [];
  }
}

function isZodError(value: unknown): value is ZodError {
  return value instanceof Error && value.name === "ZodError";
}

export class QueryParametersParseError extends Error {
  readonly statusCode = 400;
  readonly errors: readonly ErrorDetail[];

  constructor({ issues }: ZodError) {
    super("Invalid query parameters");

    this.name = "QueryParametersParseError";
    this.errors = zodIssuesToErrorDetails(issues);
  }
}
