import { route } from "@domain";
import { throwUdpWriteError } from "@services/udp";

export const handler = route(
  "POST /v1/preferences/local-council",
  async ({ auth, body, integrations }) => {
    const result = await integrations.udpSaveLocalAuthority({
      headers: { "requesting-service-user-id": auth.userId },
      body,
    });

    if (!result.ok) {
      throwUdpWriteError(result.error, {
        userId: auth.userId,
        conflictMessage:
          "Update rejected because a newer version already exists",
        failureMessage: "Failed to save local authority",
      });
    }

    return { status: 204 };
  },
);
