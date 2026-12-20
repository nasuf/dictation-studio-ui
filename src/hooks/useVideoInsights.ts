import { useEffect, useState } from "react";
import { api } from "@/api/api";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { VideoInsights } from "@/utils/type";

// While the first viewer's generation fills in, check again this often (the overview takes a few
// seconds, each batch of sentences about ten)
const POLL_MS = 1500;

// The video's AI insights in the explanation language, loaded once per video and language and shared by
// the overview popover and the per-sentence analysis buttons. The first viewer of a video starts the
// generation; this keeps polling until it is done, showing what has come back so far.
export function useVideoInsights(channelId?: string, videoId?: string, enabled = true, transcriptVersion?: string) {
  // Not sent: the server reads it from the account. Listed so a change loads them again.
  const lang = useExplanationLanguage();
  const [insights, setInsights] = useState<VideoInsights | null>(null);

  useEffect(() => {
    setInsights(null);
    if (!channelId || !videoId || !enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      api
        .getVideoInsights(channelId, videoId)
        .then((response) => {
          if (cancelled || (transcriptVersion && response.data?.transcriptVersion !== transcriptVersion)) return;
          setInsights(response.data);
          if (response.data?.status === "generating") timer = setTimeout(load, POLL_MS);
        })
        .catch(() => !cancelled && setInsights(null));
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [channelId, videoId, enabled, lang, transcriptVersion]);

  const shown =
    (!transcriptVersion || insights?.transcriptVersion === transcriptVersion) &&
    (insights?.status === "ready" || insights?.status === "generating") && insights.access ? insights : null;
  return { insights: shown, setInsights };
}
