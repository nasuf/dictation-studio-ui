import { useEffect, useState } from "react";
import { api } from "@/api/api";
import type { AiQuota, SemanticSession } from "@/utils/type";

/** The videos left for meaning dictation, in every mode: the open session's own count, or the account's before one is open. */
export function useMeaningQuota(session: SemanticSession | null, video: string, enabled: boolean): AiQuota | null {
  const [quota, setQuota] = useState<AiQuota | null>(null);
  const current = session?.quota;
  useEffect(() => { if (current) setQuota(current); }, [current]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api.getAiUsage()
      .then(({ data }) => { if (live) setQuota(data.items.semantic_dictation); })
      .catch(() => { /* Only a hint: the modes work without it */ });
    return () => { live = false; };
  }, [video, enabled]);
  return current ?? quota;
}
