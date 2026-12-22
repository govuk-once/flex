import type { Logger } from "@flex/logging";
import type { HeaderConfig } from "@flex/utils";
import {
  QueryParametersParseError,
  RequestBodyParseError,
  UserId,
} from "@flex/utils";
import type { ZodType } from "zod";
import { ZodError } from "zod";

import type {
  DomainIntegrations,
  LambdaContext,
  LambdaEvent,
  RouteAuth,
} from "../types";
import { AuthorizationError } from "../utils/errors";
import { resolveHeaders } from "./headers";
import type { ResolvedResource } from "./resolve-config";
import type { RouteStore } from "./store";

export interface BuildContextOptions {
  gateway: "public" | "private";
  logger: Logger;
  bodySchema?: ZodType;
  querySchema?: ZodType;
  resources?: Readonly<Record<string, ResolvedResource>>;
  featureFlags?: Readonly<Record<string, boolean>>;
  headers?: Readonly<Record<string, HeaderConfig>>;
  integrations?: DomainIntegrations;
}

export function buildHandlerContext(
  event: LambdaEvent,
  context: LambdaContext,
  {
    gateway,
    logger,
    bodySchema,
    querySchema,
    resources: resourcesProp,
    featureFlags,
    headers,
    integrations,
  }: BuildContextOptions,
): RouteStore {
  const pathParams = extractPathParams(event.pathParameters);
  const body = extractRequestBody(event.body, bodySchema);
  const queryParams = extractQueryParams(
    event.queryStringParameters,
    querySchema,
  );
  const resources = resourcesProp
    ? extractResources(context, resourcesProp)
    : undefined;
  return {
    logger,
    ...(gateway === "public" && { auth: extractAuth(event.requestContext) }),
    ...(body !== undefined && { body }),
    ...(pathParams && { pathParams }),
    ...(queryParams && { queryParams }),
    ...(resources && { resources }),
    ...(featureFlags && { featureFlags }),
    ...(headers && { headers: resolveHeaders(headers, event.headers) }),
    ...(integrations && { integrations }),
  };
}

function extractAuth(requestContext: LambdaEvent["requestContext"]): RouteAuth {
  const { success, data } = UserId.safeParse(
    requestContext.authorizer.pairwiseId,
  );

  if (!success) throw new AuthorizationError();

  return {
    userId: data,
  };
}

function extractPathParams(
  pathParameters: LambdaEvent["pathParameters"],
): Readonly<Record<string, string>> | undefined {
  if (!pathParameters || Object.keys(pathParameters).length === 0) {
    return;
  }

  return Object.fromEntries(
    Object.entries(pathParameters).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

function extractQueryParams(
  queryStringParameters: LambdaEvent["queryStringParameters"],
  schema?: ZodType,
) {
  if (!schema) return;

  try {
    return schema.parse(queryStringParameters ?? {}) as Readonly<
      Record<string, unknown>
    >;
  } catch (error) {
    if (error instanceof ZodError) {
      throw new QueryParametersParseError(error);
    }

    throw error;
  }
}

function extractRequestBody(body: LambdaEvent["body"], schema?: ZodType) {
  if (!schema) return;

  try {
    return schema.parse(typeof body === "string" ? JSON.parse(body) : body);
  } catch (error) {
    throw new RequestBodyParseError("Invalid request body", error);
  }
}

export type UndeclaredInputPart = "body" | "query";

export function findUndeclaredInput(
  event: Pick<LambdaEvent, "body" | "queryStringParameters">,
  {
    bodySchema,
    querySchema,
  }: Pick<BuildContextOptions, "bodySchema" | "querySchema">,
): UndeclaredInputPart[] {
  const parts: UndeclaredInputPart[] = [];

  if (!bodySchema && hasContent(event.body)) parts.push("body");
  if (!querySchema && hasContent(event.queryStringParameters)) {
    parts.push("query");
  }

  return parts;
}

function hasContent(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return false;
  if (typeof value === "object") return Object.keys(value).length > 0;

  return true;
}

function extractResources(
  context: LambdaContext,
  resources: Readonly<Record<string, ResolvedResource>>,
) {
  return Object.fromEntries(
    Object.entries(resources).map(([key, { type, value }]) => {
      if (type === "kms" || type === "kms:list" || type === "ssm") {
        return [key, value];
      }

      const contextValue = (context as unknown as Record<string, unknown>)[key];

      if (typeof contextValue !== "string") {
        throw new TypeError(
          `"${key}" (${type}) resource was not resolved by middleware`,
        );
      }

      return [key, contextValue];
    }),
  );
}
