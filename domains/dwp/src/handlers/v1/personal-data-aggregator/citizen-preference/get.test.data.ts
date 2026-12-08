import { CitizenPreferenceResponse } from "@schemas/citizen-preference-response";

export function getTestData(): CitizenPreferenceResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      mobileNumbers: [
        "++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++++(11)1/13/91/1-82873342143.-906.2 1-/84 851 08",
      ],
      landlinesNumber: [
        "++++++++++++++++++++++++++++++++++++++++++++++++++26893009354 549.47.85 -- 04353-850 0-45346085./820836350741.17-473",
      ],
      emailAddresses: [
        "Wrx.hpfdg%FCQCdG*pBjK*s%Cgx.D8AK3bbcimQ7BYqPZE9aSoHhe3Zir%6vCkzS@qelT-JKU8hbc59ZhvKl6eQZCxUDTQo-2DiBWUX6CNUOoGzHunDsXCotiCCOeakOyuSmiEVgMRBGmBWYywEdxMI",
      ],
      correspondenceIsResidential: true,
      correspondenceAddresses: [
        "SzDxOiQtvnkjSWYL3B9ZZHWnBXT 1IXqtHAjZT6VLlxmkMfolND77Tn at9",
      ],
      languagePreferences: "EN",
      reasonableAdjustments: ["string"],
    },
  };
}
