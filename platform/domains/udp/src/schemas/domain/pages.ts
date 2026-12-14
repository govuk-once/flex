import { z } from "zod";

import { visitedPageSchema } from "../common";

export const domainVisitedPagesSchema = z.array(visitedPageSchema);

export { visitedPageSchema as inboundAddVisitedPageRequestSchema } from "../common";

export const inboundDeleteVisitedPagesQuerySchema = z.object({
  ids: z.string().min(1).optional(),
  all: z.stringbool().optional(),
});
