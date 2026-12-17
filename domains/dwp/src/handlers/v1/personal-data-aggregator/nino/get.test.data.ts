import { NinoResponse } from "@schemas/personal-data/nino-response";

export function getTestData(): NinoResponse {
  return {
    type: "Type 1",
    identifier: "Identifier 1",
  };
}
