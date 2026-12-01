import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "DELETE /v1/activity/searches",
  async ({ auth, integrations, logger }) => {
    const postResult = await integrations.udpPostSearches({
      headers: { "requesting-service-user-id": auth.userId },
      body: {
        searches: {
          selectedSearches: [],
        },
      },
    });

    if (!postResult.ok) {
      const { status } = postResult.error;

      if (status === 409) {
        logger.error("Delete rejected because a newer version already exists", {
          status,
          userId: auth.userId,
        });

        throw new createHttpError.Conflict();
      }

      logger.error(
        `Post of empty (deleted) collection returned error ${JSON.stringify(postResult.error)}`,
        {
          userId: auth.userId,
        },
      );

      throw new createHttpError.BadGateway();
    }

    return { status: 201 };
  },
);
