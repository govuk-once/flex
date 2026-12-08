import { ResidencyResponse } from "@schemas/residency-response";

export function getTestData(): ResidencyResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      address_line1:
        "PYhxwnTKMFcRbZztROGcyttKAXIDLsdELusfNgFzedimIoTXkyGUadYHbPYRqunjnhf", // pragma: allowlist secret
      address_line2:
        "VmvQKFDMhKdJgElbuACyvKNosvwmmkekZIrcReRtPqwjXkpZUvJHehmLYwMRDpk", // pragma: allowlist secret
      post_town: "Ky",
      postcode: "CF10 1EP",
    },
  };
}
