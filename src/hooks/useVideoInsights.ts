import { useEffect, useState } from "react";
import { api } from "@/api/api";
import { VideoInsights } from "@/utils/type";

// The video's AI insights, loaded once per video and shared by the overview popover
// and the per-sentence analysis buttons.
export function useVideoInsights(channelId?: string, videoId?: string, enabled = true) {
  const [insights, setInsights] = useState<VideoInsights | null>(null);

  useEffect(() => {
    setInsights(null);
    if (!channelId || !videoId || !enabled) return;
    let cancelled = false;
    api
      .getVideoInsights(channelId, videoId)
      .then((response) => !cancelled && setInsights(response.data))
      .catch(() => !cancelled && setInsights(null));
    return () => {
      cancelled = true;
    };
  }, [channelId, videoId, enabled]);

  const ready = insights?.status === "ready" && insights.access ? insights : null;
  return { insights: ready, setInsights };
}
