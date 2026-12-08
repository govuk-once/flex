import { NinoResponse } from "@schemas/nino-response";

export function getTestData(): NinoResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      type: "Type 1",
      identifier: "Identifier 1",
    },
  };
}
