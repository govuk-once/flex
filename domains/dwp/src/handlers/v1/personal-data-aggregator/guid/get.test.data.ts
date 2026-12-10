import { GuidResponse } from "@schemas/personal-data/guid-response";

export function getTestData(): GuidResponse {
  return {
    data: {
      type: "guid type 1",
      identifier: "30fcecbe-dd60-40ae-bec9-60afa953fa78",
    },
  };
}
