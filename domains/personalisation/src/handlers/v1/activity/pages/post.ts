import { route } from "@domain";
import { throwUdpWriteError } from "@services/udp";

export const handler = route(
  "POST /v1/activity/pages",
  async ({ auth, body, integrations }) => {
    const result = await integrations.udpAddVisitedPage({
      headers: { "requesting-service-user-id": auth.userId },
      body,
    });

    if (!result.ok) {
      throwUdpWriteError(result.error, {
        userId: auth.userId,
        conflictMessage:
          "Update rejected because a newer version already exists",
        failureMessage: "Failed to add visited page",
      });
    }

    return { status: 204 };
  },
);
