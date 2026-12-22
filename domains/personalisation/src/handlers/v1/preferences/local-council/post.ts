import { route } from "@domain";
import createHttpError from "http-errors";

export const handler = route(
  "POST /v1/preferences/local-council",
  async ({ auth, body, integrations, logger }) => {
    const result = await integrations.udpSaveLocalAuthority({
      headers: { "requesting-service-user-id": auth.userId },
      body,
    });

    if (!result.ok) {
      logger.error("Failed to save local authority", {
        status: result.error.status,
        body: result.error.body,
      });

      throw new createHttpError.BadGateway();
    }

    return { status: 204 };
  },
);
