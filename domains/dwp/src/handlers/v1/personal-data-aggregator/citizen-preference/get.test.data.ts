import { CitizenPreferenceResponse } from "@schemas/citizen-preference-response";

export function getTestData(): CitizenPreferenceResponse {
  return {
    statusCode: "200",
    status: "success",
    data: {
      mobileNumbers: ["07700 900 123", "07700 900 601"],
      landlinesNumber: ["029 2018 0321"],
      emailAddresses: ["myemail@somemailbox.com"],
      correspondenceIsResidential: true,
      correspondenceAddresses: [
        "53 Alexandra Hill, Cyncoed, Cardiff, South Glamorgan, CF23 8ST",
      ],
      languagePreferences: "EN",
      reasonableAdjustments: ["large text"],
    },
  };
}
