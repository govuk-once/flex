import { routeContext } from "@domain";
import type { UserId } from "@flex/utils";
import createHttpError from "http-errors";

type WriteRoute =
  | "PATCH /v1/preferences/topics"
  | "PATCH /v1/activity/searches"
  | "DELETE /v1/activity/searches"
  | "DELETE /v1/activity/searches/:term"
  | "POST /v1/activity/pages"
  | "POST /v1/preferences/local-council";

const getCtx = routeContext<WriteRoute>;

interface UdpWriteErrorOptions {
  userId: UserId;
  conflictMessage: string;
  failureMessage: string;
}

/**
 * Logs a failed UDP write and throws the matching HTTP error:
 * `409` (a newer version already exists) becomes `Conflict`, anything else `BadGateway`.
 */
export function throwUdpWriteError(
  { status }: { status: number },
  { userId, conflictMessage, failureMessage }: UdpWriteErrorOptions,
): never {
  const { logger } = getCtx();

  if (status === 409) {
    logger.error(conflictMessage, { status, userId });
    throw new createHttpError.Conflict();
  }

  logger.error(failureMessage, { status, userId });
  throw new createHttpError.BadGateway();
}
