import { BenefitTypeResponse } from "@schemas/reference-data/benefit-type";

export function getTestData(): BenefitTypeResponse {
  return [
    {
      code: "AA",
      name: "Attendance Allowance",
      frequency: "Usually every 4 weeks",
      url: "https://www.gov.uk/attendance-allowance",
    },
    {
      code: "CA",
      name: "Carer's Allowance",
      frequency: "Weekly in advance or every 4 weeks",
      url: "https://www.gov.uk/carers-allowance",
    },
    {
      code: "DLA",
      name: "Disability Living Allowance",
      frequency: "Usually every 4 weeks",
      url: "https://www.gov.uk/dla-disability-living-allowance-benefit",
    },
    {
      code: "ESA",
      name: "Employment and Support Allowance",
      frequency: "Usually every 2 weeks",
      url: "https://www.gov.uk/employment-support-allowance",
    },
    {
      code: "JSA",
      name: "Jobseeker's Allowance",
      frequency: "Usually every 2 weeks",
      url: "https://www.gov.uk/jobseekers-allowance",
    },
    {
      code: "MA",
      name: "Maternity Allowance",
      frequency: "Every 2 or 4 weeks",
      url: "https://www.gov.uk/maternity-allowance",
    },
    {
      code: "PC",
      name: "Pension Credit",
      frequency: "Usually every 4 weeks",
      url: "https://www.gov.uk/pension-credit",
    },
    {
      code: "PIP",
      name: "Personal Independence Payment",
      frequency: "Usually every 4 weeks",
      url: "https://www.gov.uk/pip",
    },
    {
      code: "SP",
      name: "State Pension",
      frequency: "Usually every 4 weeks",
      url: "https://www.gov.uk/new-state-pension",
    },
    {
      code: "UC",
      name: "Universal Credit",
      frequency: "Every month",
      url: "https://www.gov.uk/sign-in-universal-credit",
    },
  ];
}
