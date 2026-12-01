import { z } from "zod";

import { visitedPageSchema } from "../domain/pages";

export const VisitedPagesResponseSchema = z
  .object({ data: visitedPageSchema, last_updated: z.iso.datetime() })
  .transform(({ data }) => [data]);
export type VisitedPagesResponse = z.output<typeof VisitedPagesResponseSchema>;
