import { CitizenPreferenceResponse } from "@schemas/personal-data/citizen-preference-response";

export function getTestData(): CitizenPreferenceResponse {
  return {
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
