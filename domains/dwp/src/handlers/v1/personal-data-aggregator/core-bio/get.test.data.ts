import { CoreBioResponse } from "@schemas/personal-data/core-bio-response";

export function getTestData(): CoreBioResponse {
  return {
    data: {
      firstName: "John",
      middleName: "",
      lastName: "Yossarian",
      dob: "1958-01-30",
    },
  };
}
