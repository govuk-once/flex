import { JSAPSNotesResponse } from "@schemas/personal-data/jsaps-notes-response";

export function getTestData(): JSAPSNotesResponse {
  return {
    data: [
      {
        createdDate: "2024-11-24",
        note: "NWM WWNI YL NCLC",
      },
    ],
  };
}
