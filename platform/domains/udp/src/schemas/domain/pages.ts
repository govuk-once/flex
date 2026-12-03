import { z } from "zod";

import { visitedPageSchema } from "../common";

export const domainVisitedPagesSchema = z.array(visitedPageSchema);

export { visitedPageSchema as inboundAddVisitedPageRequestSchema } from "../common";
