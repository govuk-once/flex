import type { Logger } from "@flex/logging";
import { addSecretValue, injectLambdaContext } from "@flex/logging";
import { emitTelemetry, TelemetryEvent } from "@flex/telemetry";
import middy from "@middy/core";
import httpErrorHandler from "@middy/http-error-handler";
import httpHeaderNormalizer from "@middy/http-header-normalizer";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import secretsManagerMiddleware, {
  secretsManagerParam,
} from "@middy/secrets-manager";
import ssmMiddleware from "@middy/ssm";
import { APIGatewayProxyResult } from "aws-lambda";

import type { LambdaEvent, LambdaResult } from "../types";
import type { ResolvedResource } from "./resolve-config";

export interface MiddlewareOptions {
  readonly logger: Logger;
  readonly logLevel: string;
  readonly hasRequestBody: boolean;
  readonly resources?: Readonly<Record<string, ResolvedResource>>;
}

export function configureMiddleware({
  logger,
  logLevel,
  hasRequestBody,
  resources,
}: MiddlewareOptions): middy.MiddyfiedHandler<
  LambdaEvent,
  APIGatewayProxyResult
> {
  const middyHandler = middy<LambdaEvent, LambdaResult>()
    .use(
      httpErrorHandler({
        logger: ({ name, message, stack }: Error) => {
          logger.error("Unhandled error", { detail: { name, message, stack } });
        },
      }),
    )
    .use(
      injectLambdaContext(logger, {
        logEvent: logLevel === "DEBUG" || logLevel === "TRACE",
        correlationIdPath: 'headers."x-correlation-id"',
      }),
    );

  if (hasRequestBody) {
    middyHandler
      .use(httpHeaderNormalizer())
      .use(httpJsonBodyParser<LambdaEvent>())
      .use(reportBodyParserRejection());
  }

  if (resources && Object.keys(resources).length > 0) {
    const entries = Object.entries(resources);
    const secrets = entries.filter(([_, { type }]) => type === "secret");

    if (secrets.length > 0) {
      middyHandler
        .use(
          secretsManagerMiddleware({
            fetchData: Object.fromEntries(
              secrets.map(([key, { value }]) => [
                key,
                secretsManagerParam(value),
              ]),
            ),
            setToContext: true,
          }),
        )
        .use(registerSecretsForRedaction(secrets.map(([key]) => key)));
    }

    const params = entries.filter(([_, { type }]) => type === "ssm:runtime");

    if (params.length > 0) {
      middyHandler.use(
        ssmMiddleware({
          fetchData: Object.fromEntries(
            params.map(([key, { value }]) => [key, value]),
          ),
          setToContext: true,
        }),
      );
    }
  }

  return middyHandler;
}

const BODY_PARSER_PACKAGE = "@middy/http-json-body-parser";

function reportBodyParserRejection(): middy.MiddlewareObj<
  LambdaEvent,
  LambdaResult
> {
  return {
    onError: ({ error, event }) => {
      const { cause, statusCode } = (error ?? {}) as {
        cause?: { package?: string };
        statusCode?: number;
      };

      if (cause?.package !== BODY_PARSER_PACKAGE) return;

      emitTelemetry(TelemetryEvent.request_validation_failed, {
        part: "body",
        reason: statusCode === 415 ? "content_type" : "malformed",
        path: event.path,
        route: event.resource,
      });
    },
  };
}

function registerSecretsForRedaction(
  keys: readonly string[],
): middy.MiddlewareObj<LambdaEvent, LambdaResult> {
  return {
    before: ({ context }) => {
      const loaded = context as unknown as Record<string, unknown>;
      keys.forEach((key) => {
        addSecretValue(loaded[key]);
      });
    },
  };
}
