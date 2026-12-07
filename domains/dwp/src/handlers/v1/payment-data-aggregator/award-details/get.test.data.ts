import { AwardDetailsResponse } from "@schemas/award-details-response";

const getAdjustedDateLocal = (daysToAdd: number): Date => {
  const adjustedDate = new Date();
  adjustedDate.setDate(adjustedDate.getDate() + daysToAdd);
  return adjustedDate;
};

export function getTestData(): AwardDetailsResponse {
  const futureDate = getAdjustedDateLocal(2);

  const year = futureDate.getFullYear().toString();
  const month = String(futureDate.getMonth() + 1).padStart(2, "0");
  const monthName = futureDate.toLocaleString("en-GB", { month: "long" });
  const day = String(futureDate.getDate()).padStart(2, "0");

  return {
    awardDetailsResponse: {
      statusCode: "200",
      status: "success",
      data: {
        ame_last_issued: {
          status: "abc",
          statusCode: "123",
          data: [
            {
              status: "ISS",
              statusCode: 1,
              statusDescription: "Issued",
              amountsPerBenefitCode: [
                {
                  benefitShortName: "PIP",
                  benefitName: "Personal Independence Payment",
                  amount: 1000.5,
                  benefitCode: 5100,
                },
                {
                  benefitShortName: "PIP",
                  benefitName: "Personal Independence Payment",
                  amount: 999.5,
                  benefitCode: 5100,
                },
              ],
              issueDate: "2026-11-14",
              dueDate: "2026-11-24",
              netAmount: 3088,
              deductionValue: 0.5,
              benefitCodes: [5100],
              amount: 2000,
              translatedDueDate: "24 November 2026",
            },
          ],
        },
        ame_upcoming: {
          status: "abc",
          statusCode: "123",
          data: [
            {
              status: "ISS",
              statusCode: 1,
              statusDescription: "Issued",
              amountsPerBenefitCode: [
                {
                  benefitShortName: "PIP",
                  benefitName: "Personal Independence Payment",
                  amount: 1000.5,
                  benefitCode: 5100,
                },
                {
                  benefitShortName: "PIP",
                  benefitName: "Personal Independence Payment",
                  amount: 999.5,
                  benefitCode: 5100,
                },
              ],
              issueDate: "2026-11-25",
              dueDate: `${year}-${month}-${day}`,
              netAmount: 3088,
              deductionValue: 0.5,
              benefitCodes: [5100],
              amount: 2000,
              translatedDueDate: `${day} ${monthName} ${year}`,
            },
          ],
        },
        sas_award_details: {
          status: "abc",
          statusCode: "123",
          data: [
            {
              AA: {
                statusCode: 200,
                status: "success",
                data: {
                  award_name: "attendance_allowance",
                  award_start_date: "1995-01-09",
                  award_amount_breakdown: [
                    {
                      name: "care",
                      amount: 250,
                      rate: "high",
                      startDate: "2018-01-01",
                    },
                  ],
                },
              },
              DLA: {
                statusCode: 200,
                status: "success",
                data: {
                  award_name: "disability_living_allowance",
                  award_start_date: "2000-09-28",
                  award_amount_breakdown: [
                    {
                      name: "mobility",
                      amount: 990,
                      rate: "high",
                      startDate: "2000-09-28",
                    },
                    {
                      name: "care",
                      amount: 990,
                      rate: "medium",
                      startDate: "2000-09-28",
                      endDate: "2026-09-01",
                    },
                  ],
                },
              },
              ESA: {
                statusCode: 404,
                status: "failure",
                message: "Request failed with status code 404",
              },
              PIP: {
                statusCode: 200,
                status: "success",
                data: {
                  award_name: "personal_independence_payment",
                  award_start_date: "0000-00-00 [yyyy-mm-dd].",
                  award_end_date: "0000-00-00 [yyyy-mm-dd].",
                  award_type: "other",
                  payment_frequency: undefined,
                  award_amount: 2000,
                  deduction_amount: 0.5,
                  award_amount_breakdown: [
                    {
                      name: "mobility",
                      amount: 1999.5,
                      rate: "standard",
                      startDate: "2020-05-02",
                      endDate: "2029-12-02",
                    },
                    {
                      name: "daily_living",
                      amount: 1999.5,
                      rate: "enhanced",
                      startDate: "2019-06-06",
                    },
                  ],
                  deduction_amount_breakdown: undefined,
                },
              },
              SP: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
              IS: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
              JSA: {
                statusCode: 404,
                status: "failure",
                message: "Request failed with status code 404",
              },
              PC: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
              IB: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
              SDA: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
              CA: {
                statusCode: 500,
                status: "failure",
                message: "Invalid URL",
              },
            },
          ],
        },
      },
    },
  };
}
