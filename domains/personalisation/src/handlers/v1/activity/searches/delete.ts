import { route } from "@domain";
import { throwUdpWriteError } from "@services/udp";

export const handler = route(
  "DELETE /v1/activity/searches",
  async ({ auth, integrations }) => {
    const postResult = await integrations.udpPostSearches({
      headers: { "requesting-service-user-id": auth.userId },
      body: {
        searches: {
          selectedSearches: [],
        },
      },
    });

    if (!postResult.ok) {
      throwUdpWriteError(postResult.error, {
        userId: auth.userId,
        conflictMessage:
          "Delete rejected because a newer version already exists",
        failureMessage: "Failed to delete all user searches",
      });
    }

    return { status: 201 };
  },
);
