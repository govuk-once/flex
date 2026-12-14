import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "DELETE /v1/activity/pages",
  async ({ auth, queryParams, integrations, logger }) => {
    const { all, ids } = queryParams;

    let query: Record<string, string>;

    if (all === true) {
      query = { all: "true" };
    } else if (ids === undefined) {
      throw new createHttpError.BadRequest(
        "Must provide either ids or all=true",
      );
    } else {
      query = { ids };
    }

    const result = await integrations.udpDeleteVisitedPages({
      headers: { "requesting-service-user-id": auth.userId },
      query,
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
