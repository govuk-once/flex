import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "DELETE /v1/activity/pages",
  async ({ auth, queryParams, integrations, logger }) => {
    const { all, ids } = queryParams;

    if (all !== true && ids === undefined) {
      throw new createHttpError.BadRequest(
        "Must provide either ids or all=true",
      );
    }

    const result = await integrations.udpDeleteVisitedPages({
      headers: { "requesting-service-user-id": auth.userId },
      query: all === true ? { all: "true" } : { ids: ids ?? "" },
    });

    // Deleting something that is already gone is a success.
    if (!result.ok && result.error.status !== 404) {
      logger.error("Failed to delete visited pages", {
        status: result.error.status,
      });

      throw new createHttpError.BadGateway();
    }

    return { status: 204 };
  },
);
