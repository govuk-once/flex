import { CoreBioResponse } from "@schemas/core-bio-response";

export function getTestData(): CoreBioResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      firstName: "uMApXplQWjeirZgRMmp",
      middleName: "Vui",
      lastName:
        "EQllVuoScSPexVndpbomZdbDaZKoVXfAUBoGNLDdWyEhDOfdOZvVLMDXYFCBDgynzPeXuewYKhCygeMJlAO", // pragma: allowlist secret
      dob: "1958-01-30",
    },
  };
}
