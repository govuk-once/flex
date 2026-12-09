import { RelationshipResponse } from "@schemas/personal-data/relationship-response";

export function getTestData(): RelationshipResponse {
  return {
    data: {
      pab: [
        {
          firstName: "Milo",
          middleName: "",
          lastName: "Minderbinder",
          dob: "2002-12-06",
          relationshipType: "appointee",
          relationshipTypeName: "appointee",
          guid: "fabc62c9-8262-4396-9670-452a4d400834",
        },
      ],
      partner: [
        {
          firstName: "Sue",
          middleName: "Anne",
          lastName: "Ducket",
          dob: "1984-10-31",
          relationshipType: "partner",
          relationshipTypeName: "Partner",
          guid: "4d824d4a-b015-4dbd-9980-e417770090fc",
        },
      ],
      care: [
        {
          firstName: "Dan",
          middleName: "Cecil, Hogmanay",
          lastName: "Daneeka",
          dob: "1965-05-30",
          relationshipType: "care",
          relationshipTypeName: "Care",
          guid: "f1296b4a-cb02-4fc0-9daa-6537293b8d48",
        },
        {
          firstName: "Major",
          middleName: "Major",
          lastName: "Major",
          dob: "1965-05-30",
          relationshipType: "care",
          relationshipTypeName: "Care",
          guid: "49916e57-229a-4ba1-a142-e2949015bd62",
        },
      ],
    },
  };
}
