import { CoreBioResponse } from "@schemas/personal-data/core-bio-response";

export function getTestData(): CoreBioResponse {
  return {
    data: {
      firstName: "Dennis",
      middleName: "Patrick",
      lastName: "Gumby",
      dob: "1958-01-30",
    },
  };
}
