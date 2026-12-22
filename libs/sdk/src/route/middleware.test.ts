import { addSecretValue, injectLambdaContext, logger } from "@flex/logging";
import { emitTelemetry, TelemetryEvent } from "@flex/telemetry";
import { it } from "@flex/testing";
import httpErrorHandler from "@middy/http-error-handler";
import httpHeaderNormalizer from "@middy/http-header-normalizer";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import secretsManager, { secretsManagerParam } from "@middy/secrets-manager";
import ssm from "@middy/ssm";
import { assert, beforeEach, describe, expect, vi } from "vitest";

import type { MiddlewareOptions } from "./middleware";
import { configureMiddleware } from "./middleware";
import type { ResolvedResource } from "./resolve-config";

vi.mock("@flex/logging");
vi.mock("@flex/telemetry");
vi.mock("@middy/http-error-handler");
vi.mock("@middy/http-header-normalizer");
vi.mock("@middy/http-json-body-parser");
vi.mock("@middy/secrets-manager");
vi.mock("@middy/ssm");

const mockMiddyUse = vi.hoisted(() => vi.fn());
const mockMiddy = vi.hoisted(() => {
  const instance = { use: mockMiddyUse };
  mockMiddyUse.mockReturnValue(instance);
  return instance;
});

vi.mock("@middy/core", () => ({
  default: vi.fn(() => mockMiddy),
  secretsManagerParam: vi.fn((id: string) => ({ id })),
}));

const options: MiddlewareOptions = {
  logger,
  logLevel: "INFO",
  hasRequestBody: false,
};

interface RedactionMiddleware {
  before: (request: { context: Record<string, unknown> }) => void;
}

interface BodyParserReporter {
  onError: (request: {
    error: unknown;
    event: Record<string, unknown>;
  }) => void;
}

function findBodyParserReporter(): BodyParserReporter | undefined {
  return mockMiddyUse.mock.calls
    .map(([middleware]: unknown[]) => middleware)
    .find(
      (middleware): middleware is BodyParserReporter =>
        typeof middleware === "object" &&
        middleware !== null &&
        "onError" in middleware,
    );
}

function findRedactionMiddleware(): RedactionMiddleware | undefined {
  return mockMiddyUse.mock.calls
    .map(([middleware]: unknown[]) => middleware)
    .find(
      (middleware): middleware is RedactionMiddleware =>
        typeof middleware === "object" &&
        middleware !== null &&
        "before" in middleware,
    );
}

describe("configureMiddleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the configured middy handler instance", () => {
    expect(configureMiddleware(options)).toBe(mockMiddy);
  });

  describe("HTTP Error Handler Middleware", () => {
    it("registers middleware to the handler", () => {
      configureMiddleware(options);

      expect(httpErrorHandler).toHaveBeenCalledOnce();
    });

    it("Forwards errors to a custom logger", () => {
      const middleware = vi.mocked(httpErrorHandler);

      const error = new Error("Uncaught test error");

      configureMiddleware(options);

      assert(middleware.mock.lastCall);

      const [{ logger: middlewareLogger } = {}] = middleware.mock.lastCall;

      assert(typeof middlewareLogger === "function");

      middlewareLogger(error);

      expect(logger.error).toHaveBeenCalledExactlyOnceWith("Unhandled error", {
        detail: {
          name: "Error",
          message: "Uncaught test error",
          stack: expect.any(String) as string,
        },
      });
    });
  });

  describe("Lambda Context Middleware", () => {
    it("registers middleware to the handler", () => {
      vi.mocked(injectLambdaContext).mockReturnValueOnce({});

      configureMiddleware(options);

      expect(mockMiddyUse).toHaveBeenCalledWith({});
      expect(injectLambdaContext).toHaveBeenCalledExactlyOnceWith(logger, {
        correlationIdPath: 'headers."x-correlation-id"',
        logEvent: false,
      });
    });

    it.for([
      { state: "disables", logLevel: "INFO", logEvent: false },
      { state: "enables", logLevel: "DEBUG", logEvent: true },
      { state: "enables", logLevel: "TRACE", logEvent: true },
      { state: "disables", logLevel: "WARN", logEvent: false },
      { state: "disables", logLevel: "ERROR", logEvent: false },
      { state: "disables", logLevel: "SILENT", logEvent: false },
      { state: "disables", logLevel: "CRITICAL", logEvent: false },
    ])(
      "$state event logging when log level is $logLevel",
      ({ logEvent, logLevel }) => {
        configureMiddleware({ ...options, logLevel });

        expect(injectLambdaContext).toHaveBeenCalledExactlyOnceWith(
          logger,
          expect.objectContaining({ logEvent }),
        );
      },
    );
  });

  describe("HTTP Header Normaliser Middleware", () => {
    it("registers middleware to the handler", () => {
      configureMiddleware({ ...options, hasRequestBody: true });

      expect(httpHeaderNormalizer).toHaveBeenCalledOnce();
    });

    it("does not register middleware if the event does not include a request body", () => {
      configureMiddleware(options);

      expect(httpHeaderNormalizer).not.toHaveBeenCalled();
    });
  });

  describe("HTTP JSON Body Parser Middleware", () => {
    it("registers middleware to the handler when event includes a request body", () => {
      configureMiddleware({ ...options, hasRequestBody: true });

      expect(httpJsonBodyParser).toHaveBeenCalledOnce();
    });

    it("omits middleware if the event does not include a request body", () => {
      configureMiddleware(options);

      expect(httpJsonBodyParser).not.toHaveBeenCalled();
    });

    it.for([
      {
        rejection: "a non JSON content type",
        statusCode: 415,
        reason: "content_type",
      },
      { rejection: "malformed JSON", statusCode: 422, reason: "malformed" },
    ])(
      "emits request validation telemetry when the body parser rejects $rejection",
      ({ statusCode, reason }) => {
        configureMiddleware({ ...options, hasRequestBody: true });

        findBodyParserReporter()?.onError({
          error: {
            statusCode,
            cause: { package: "@middy/http-json-body-parser" },
          },
          event: { path: "/v1/todos/123", resource: "/v1/todos/{id}" },
        });

        expect(emitTelemetry).toHaveBeenCalledExactlyOnceWith(
          TelemetryEvent.request_validation_failed,
          {
            part: "body",
            reason,
            path: "/v1/todos/123",
            route: "/v1/todos/{id}",
          },
        );
      },
    );

    it("does not emit request validation telemetry for an error the body parser did not raise", () => {
      configureMiddleware({ ...options, hasRequestBody: true });

      findBodyParserReporter()?.onError({
        error: new Error("thrown by the handler"),
        event: { path: "/v1/todos/123", resource: "/v1/todos/{id}" },
      });

      expect(emitTelemetry).not.toHaveBeenCalled();
    });
  });

  describe("Secrets Manager Middleware", () => {
    it("registers middleware to the handler", () => {
      vi.mocked(secretsManagerParam).mockImplementationOnce(
        (v: string) => `secret:${v}`,
      );

      const resources: Record<string, ResolvedResource> = {
        testSecret: { type: "secret", value: "/path/to/secret" },
      };

      configureMiddleware({ ...options, resources });

      expect(secretsManager).toHaveBeenCalledExactlyOnceWith({
        fetchData: { testSecret: "secret:/path/to/secret" }, // pragma: allowlist secret
        setToContext: true,
      });
      expect(secretsManagerParam).toHaveBeenCalledExactlyOnceWith(
        "/path/to/secret",
      );
    });

    it("registers loaded secret values for log redaction", () => {
      const resources: Record<string, ResolvedResource> = {
        testSecret: { type: "secret", value: "/path/to/secret" },
        testParam: { type: "ssm:runtime", value: "/path/to/param" },
      };

      configureMiddleware({ ...options, resources });

      const redaction = findRedactionMiddleware();
      assert(redaction);

      redaction.before({
        context: {
          testSecret: "loaded-secret-value", // pragma: allowlist secret
          testParam: "loaded-param-value",
        },
      });

      expect(addSecretValue).toHaveBeenCalledExactlyOnceWith(
        "loaded-secret-value",
      );
    });

    it("registers redaction immediately after the secrets manager middleware", () => {
      const resources: Record<string, ResolvedResource> = {
        testSecret: { type: "secret", value: "/path/to/secret" },
      };

      const secretsManagerMiddleware = { name: "secrets-manager" };
      vi.mocked(secretsManager).mockReturnValueOnce(secretsManagerMiddleware);

      configureMiddleware({ ...options, resources });

      const used = mockMiddyUse.mock.calls.map(
        ([middleware]: unknown[]) => middleware,
      );
      expect(used.indexOf(findRedactionMiddleware())).toBe(
        used.indexOf(secretsManagerMiddleware) + 1,
      );
    });

    it("omits middleware when no secret resources are provided", () => {
      configureMiddleware(options);

      expect(secretsManager).not.toHaveBeenCalled();
      expect(secretsManagerParam).not.toHaveBeenCalled();
      expect(findRedactionMiddleware()).toBeUndefined();
    });

    it("omits middleware when resources is empty", () => {
      configureMiddleware({ ...options, resources: {} });

      expect(secretsManager).not.toHaveBeenCalled();
      expect(secretsManagerParam).not.toHaveBeenCalled();
    });

    it("omits middleware when only non-secret resources exist", () => {
      const resources: Record<string, ResolvedResource> = {
        testKey: { type: "kms", value: "test-key-value" },
        testResolvedParam: { type: "ssm", value: "test-param-value" },
        testParam: { type: "ssm:runtime", value: "/path/to/param" },
      };

      configureMiddleware({ ...options, resources });

      expect(secretsManager).not.toHaveBeenCalled();
      expect(secretsManagerParam).not.toHaveBeenCalled();
    });
  });

  describe("SSM Middleware", () => {
    it("registers middleware to the handler", () => {
      const resources: Record<string, ResolvedResource> = {
        resolvedParam: { type: "ssm", value: "resolved-value" },
        testParam: { type: "ssm:runtime", value: "/path/to/param" },
      };

      configureMiddleware({ ...options, resources });

      expect(ssm).toHaveBeenCalledExactlyOnceWith({
        fetchData: { testParam: "/path/to/param" },
        setToContext: true,
      });
    });

    it("omits middleware when no SSM resources are provided", () => {
      configureMiddleware(options);

      expect(ssm).not.toHaveBeenCalled();
    });

    it("omits middleware when resources is empty", () => {
      configureMiddleware({ ...options, resources: {} });

      expect(ssm).not.toHaveBeenCalled();
    });

    it("omits middleware when only non-ssm (runtime) resources exist", () => {
      const resources: Record<string, ResolvedResource> = {
        testKey: { type: "kms", value: "test-key-value" },
        testResolvedParam: { type: "ssm", value: "test-param-value" },
        testSecret: { type: "secret", value: "/path/to/secret" },
      };

      configureMiddleware({ ...options, resources });

      expect(ssm).not.toHaveBeenCalled();
    });
  });
});
