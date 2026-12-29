import type { AiQuota } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

/** What to say when no further video can be practised by meaning: arguments for t(). */
export const meaningUsedUp = ({ period, limit, resetsAt }: AiQuota): [string, { limit: number; date: string }] => [
  period === "month" ? "semanticQuotaUsed" : "semanticFreeUsed",
  { limit, date: formatTimestamp(resetsAt, "date") },
];
