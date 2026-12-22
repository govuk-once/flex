import { route } from "@domain";
import { throwUdpWriteError } from "@services/udp";

export const handler = route(
  "PATCH /v1/preferences/topics",
  async ({ auth, body, integrations }) => {
    const result = await integrations.udpPostTopics({
      headers: { "requesting-service-user-id": auth.userId },
      body,
    });

    if (!result.ok) {
      throwUdpWriteError(result.error, {
        userId: auth.userId,
        conflictMessage:
          "Update rejected because a newer version already exists",
        failureMessage: "Failed to update user topics",
      });
    }

    return { status: 204 };
  },
);
