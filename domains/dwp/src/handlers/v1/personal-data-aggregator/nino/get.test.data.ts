import { NinoResponse } from "@schemas/nino-response";

export function getTestData(): NinoResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      type: "72QCFIVNNbchVcbiJla6SidtKKY22D6OYmj9Kl3kolici3MY2W3xZ6xi4Sia", // pragma: allowlist secret
      identifier: "unqSZNxaQ_MtLBGadtlk_sjHTnrxQRpRBujvjFzevJ", // pragma: allowlist secret
    },
  };
}
