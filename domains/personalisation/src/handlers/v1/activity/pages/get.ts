import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "GET /v1/activity/pages",
  async ({ auth, integrations, logger }) => {
    const result = await integrations.udpGetVisitedPages({
      headers: { "requesting-service-user-id": auth.userId },
    });

    if (!result.ok) {
      const { status } = result.error;

      if (status === 404) {
        logger.error("User not found when getting visited pages", {
          status,
          userId: auth.userId,
        });
        throw new createHttpError.NotFound("User not found");
      }

      logger.error("Failed to get visited pages", {
        status,
        userId: auth.userId,
      });
      throw new createHttpError.BadGateway();
    }

    return { status: 200, data: result.data };
  },
);
