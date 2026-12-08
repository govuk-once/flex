import { CoreBioResponse } from "@schemas/core-bio-response";

export function getTestData(): CoreBioResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      firstName: "Dennis",
      middleName: "Patrick",
      lastName: "Gumby",
      dob: "1958-01-30",
    },
  };
}
