import { PaymentsQueryResponse } from "@schemas/payment-data/payments-query-response";

export function getTestData(
  scenarioName: string | undefined,
): PaymentsQueryResponse {
  let data: PaymentsQueryResponse;
  switch (scenarioName?.toUpperCase()) {
    case "SCENARIO-1": {
      data = getScenario1();
      break;
    }

    case "SCENARIO-2": {
      data = getScenario2();
      break;
    }

    case "SCENARIO-3": {
      data = getScenario3();
      break;
    }

    case "SCENARIO-4": {
      data = getScenario4();
      break;
    }

    case "SCENARIO-5": {
      data = getScenario5();
      break;
    }

    case "SCENARIO-6": {
      data = getScenario6();
      break;
    }

    case "SCENARIO-7": {
      data = getScenario7();
      break;
    }

    default: {
      data = getDefaultScenario();
      break;
    }
  }

  return data;
}

function getScenario1(): PaymentsQueryResponse {
  return [] as PaymentsQueryResponse;
}

function getScenario2(): PaymentsQueryResponse {
  return [
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-09-28",
      translatedDueDate: "28 medi 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-09-21",
      translatedDueDate: "21 medi 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-09-14",
      translatedDueDate: "14 medi 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-09-07",
      translatedDueDate: "7 medi 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-08-31",
      translatedDueDate: "31 awst 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-08-24",
      translatedDueDate: "24 awst 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-08-17",
      translatedDueDate: "17 awst 2026",
    },
    {
      benefitShortName: "JSA",
      benefitName: "Job Seeker's Allowance",
      amount: "95.55",
      deductionAmount: "", // Not supplied - for future use
      awardAmount: "", // Not supplied - for future use
      status: "ISS",
      dueDate: "2026-08-07",
      translatedDueDate: "10 awst 2026",
    },
  ] as PaymentsQueryResponse;
}

function getScenario3(): PaymentsQueryResponse {
  return [] as PaymentsQueryResponse;
}

function getScenario4(): PaymentsQueryResponse {
  return [
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "PEN",
      dueDate: "2027-01-04",
      translatedDueDate: "04 ionawr 2027",
    },
  ] as PaymentsQueryResponse;
}

function getScenario5(): PaymentsQueryResponse {
  return [
    // Future payments:
    //  not included

    // Historic payments:
    // Citizen being paid on a friday - last two scheduled payments fall on bank holdays (25/12 & 01/01) so payment made day earlier
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-12-31",
      translatedDueDate: "31 rhagfyr 2026",
    }, // thu
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-12-24",
      translatedDueDate: "24 rhagfyr 2026",
    }, // thu
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-11-27",
      translatedDueDate: "27 tachwedd 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-10-30",
      translatedDueDate: "30 hydref 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-10-02",
      translatedDueDate: "02 hydref 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-09-04",
      translatedDueDate: "04 medi 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-08-07",
      translatedDueDate: "07 awst 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-07-10",
      translatedDueDate: "10 gorffennaf 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-06-12",
      translatedDueDate: "12 mehefin 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-05-15",
      translatedDueDate: "15 mai 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-04-17",
      translatedDueDate: "17 ebrill 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-03-20",
      translatedDueDate: "20 mawrth 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-02-20",
      translatedDueDate: "20 chwefror 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-01-23",
      translatedDueDate: "23 ionawr 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-12-26",
      translatedDueDate: "26 rhagfyr 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-11-28",
      translatedDueDate: "28 tachwedd 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-10-31",
      translatedDueDate: "31 hydref 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-10-03",
      translatedDueDate: "03 hydref 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-09-05",
      translatedDueDate: "05 medi 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-08-08",
      translatedDueDate: "08 awst 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-07-11",
      translatedDueDate: "11 gorffennaf 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-06-13",
      translatedDueDate: "13 mehefin 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-05-16",
      translatedDueDate: "16 mai 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-04-18",
      translatedDueDate: "18 ebrill 2025",
    },
  ] as PaymentsQueryResponse;
}

function getScenario6(): PaymentsQueryResponse {
  return [
    // pending
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "PEN",
      dueDate: "2027-01-04",
      translatedDueDate: "04 ionawr 2027",
    },
    // historic
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-12-07",
      translatedDueDate: "07 rhagfyr 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-11-09",
      translatedDueDate: "09 tachwedd 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-10-12",
      translatedDueDate: "12 hydref 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-09-14",
      translatedDueDate: "14 medi 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-08-17",
      translatedDueDate: "17 awst 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-07-20",
      translatedDueDate: "20 gorffennaf 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-06-22",
      translatedDueDate: "22 mehefin 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-05-25",
      translatedDueDate: "25 mai 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-04-27",
      translatedDueDate: "27 ebrill 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-03-30",
      translatedDueDate: "30 mawrth 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-03-02",
      translatedDueDate: "02 mawrth 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-02-02",
      translatedDueDate: "02 chwefror 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-01-05",
      translatedDueDate: "05 ionawr 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-12-08",
      translatedDueDate: "08 rhagfyr 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-11-10",
      translatedDueDate: "10 tachwedd 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-10-13",
      translatedDueDate: "13 hydref 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-09-15",
      translatedDueDate: "15 medi 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-08-18",
      translatedDueDate: "18 awst 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-07-21",
      translatedDueDate: "21 gorffennaf 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-06-23",
      translatedDueDate: "23 mehefin 2025",
    },
  ] as PaymentsQueryResponse;
}

function getScenario7(): PaymentsQueryResponse {
  return [
    // future
    // not shown -  next pip due fri 29/01/27
    // pending
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "PEN",
      dueDate: "2027-01-04",
      translatedDueDate: "04 ionawr 2027",
    },
    // historic
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-12-07",
      translatedDueDate: "07 rhagfyr 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-11-09",
      translatedDueDate: "09 tachwedd 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-10-12",
      translatedDueDate: "12 hydref 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-09-14",
      translatedDueDate: "14 medi 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-08-17",
      translatedDueDate: "17 awst 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-07-20",
      translatedDueDate: "20 gorffennaf 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-06-22",
      translatedDueDate: "22 mehefin 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-05-25",
      translatedDueDate: "25 mai 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-04-27",
      translatedDueDate: "27 ebrill 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-03-30",
      translatedDueDate: "30 mawrth 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-03-02",
      translatedDueDate: "02 mawrth 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-02-02",
      translatedDueDate: "02 chwefror 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2026-01-05",
      translatedDueDate: "05 ionawr 2026",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-12-08",
      translatedDueDate: "08 rhagfyr 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-11-10",
      translatedDueDate: "10 tachwedd 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-10-13",
      translatedDueDate: "13 hydref 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-09-15",
      translatedDueDate: "15 medi 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-08-18",
      translatedDueDate: "18 awst 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-07-21",
      translatedDueDate: "21 gorffennaf 2025",
    },
    {
      benefitShortName: "SP",
      benefitName: "State Pension",
      amount: "965.2",
      status: "ISS",
      dueDate: "2025-06-23",
      translatedDueDate: "23 mehefin 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-12-31",
      translatedDueDate: "31 rhagfyr 2026",
    }, // thu
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-12-24",
      translatedDueDate: "24 rhagfyr 2026",
    }, // thu
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-11-27",
      translatedDueDate: "27 tachwedd 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-10-30",
      translatedDueDate: "30 hydref 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-10-02",
      translatedDueDate: "02 hydref 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-09-04",
      translatedDueDate: "04 medi 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-08-07",
      translatedDueDate: "07 awst 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-07-10",
      translatedDueDate: "10 gorffennaf 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-06-12",
      translatedDueDate: "12 mehefin 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-05-15",
      translatedDueDate: "15 mai 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-04-17",
      translatedDueDate: "17 ebrill 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-03-20",
      translatedDueDate: "20 mawrth 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-02-20",
      translatedDueDate: "20 chwefror 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2026-01-23",
      translatedDueDate: "23 ionawr 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-12-26",
      translatedDueDate: "26 rhagfyr 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-11-28",
      translatedDueDate: "28 tachwedd 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-10-31",
      translatedDueDate: "31 hydref 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-10-03",
      translatedDueDate: "03 hydref 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-09-05",
      translatedDueDate: "05 medi 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-08-08",
      translatedDueDate: "08 awst 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-07-11",
      translatedDueDate: "11 gorffennaf 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-06-13",
      translatedDueDate: "13 mehefin 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-05-16",
      translatedDueDate: "16 mai 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      amount: "778.4",
      status: "ISS",
      dueDate: "2025-04-18",
      translatedDueDate: "18 ebrill 2025",
    },
  ] as PaymentsQueryResponse;
}

function getDefaultScenario(): PaymentsQueryResponse {
  return [
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2027-01-12",
      translatedDueDate: "12 ionawr 2027",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2027-01-11",
      translatedDueDate: "11 ionawr 2027",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-12-12",
      translatedDueDate: "12 rhagfyr 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-12-11",
      translatedDueDate: "11 rhagfyr 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-11-12",
      translatedDueDate: "12 tachwedd 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-11-11",
      translatedDueDate: "11 tachwedd 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-10-12",
      translatedDueDate: "12 hydref 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-10-11",
      translatedDueDate: "11 hydref 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-09-22",
      translatedDueDate: "22 medi 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-09-12",
      translatedDueDate: "12 medi 2026",
    },
    {
      benefitShortName: "AA",
      benefitName: "Attendance Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "2590",
      status: "Issued",
      dueDate: "2026-09-11",
      translatedDueDate: "11 medi 2026",
    },
    {
      benefitShortName: "CA",
      benefitName: "Carer's Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "3500",
      status: "Issued",
      dueDate: "2026-08-15",
      translatedDueDate: "15 awst 2026",
    },
    {
      benefitShortName: "ESA",
      benefitName: "Employment and Support Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "5200",
      status: "Issued",
      dueDate: "2026-08-13",
      translatedDueDate: "13 awst 2026",
    },
    {
      benefitShortName: "AA",
      benefitName: "Attendance Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "2590",
      status: "Issued",
      dueDate: "2026-08-12",
      translatedDueDate: "12 awst 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-08-12",
      translatedDueDate: "12 awst 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-08-11",
      translatedDueDate: "11 awst 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-07-12",
      translatedDueDate: "12 gorffennaf 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-07-11",
      translatedDueDate: "11 gorffennaf 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-06-12",
      translatedDueDate: "12 mehefin 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-06-11",
      translatedDueDate: "11 mehefin 2026",
    },
    {
      benefitShortName: "DLA",
      benefitName: "Disability Living Allowance",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "4000",
      status: "Issued",
      dueDate: "2026-05-12",
      translatedDueDate: "12 mai 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-05-11",
      translatedDueDate: "11 mai 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-04-11",
      translatedDueDate: "11 ebrill 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-03-11",
      translatedDueDate: "11 mawrth 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-02-11",
      translatedDueDate: "11 chwefror 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "5002",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2026-01-11",
      translatedDueDate: "11 ionawr 2026",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2025-12-11",
      translatedDueDate: "11 rhagfyr 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2025-11-11",
      translatedDueDate: "11 tachwedd 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2025-10-11",
      translatedDueDate: "11 hyrdef 2025",
    },
    {
      benefitShortName: "PIP",
      benefitName: "Personal Independence Payment",
      awardAmount: "500",
      deductionAmount: "100",
      amount: "9890",
      status: "Issued",
      dueDate: "2025-09-11",
      translatedDueDate: "11 medi 2025",
    },
  ] as PaymentsQueryResponse;
}
