import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "POST /v1/activity/pages",
  async ({ auth, body, integrations, logger }) => {
    const result = await integrations.udpAddVisitedPage({
      headers: { "requesting-service-user-id": auth.userId },
      body,
    });

    if (!result.ok) {
      const { status } = result.error;

      if (status === 409) {
        logger.error("Update rejected because a newer version already exists", {
          status,
          userId: auth.userId,
        });

        throw new createHttpError.Conflict();
      }

      logger.error("Failed to add visited page", {
        status,
        userId: auth.userId,
      });

      throw new createHttpError.BadGateway();
    }

    return { status: 204 };
  },
);
