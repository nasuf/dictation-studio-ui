import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { api } from "@/api/api";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import type { RootState } from "@/redux/store";
import type { VideoInsights } from "@/utils/type";

// Browsing a video only reads existing material. Start an uncached analysis on
// opening the guide or answering a line. All consumers still share one request.
export function useVideoInsights(
  channelId?: string, videoId?: string, enabled = true, transcriptVersion?: string, answered = false
) {
  const lang = useExplanationLanguage();
  const email = useSelector((state: RootState) => state.user.userInfo?.email);
  const scope = useMemo(() => ({ channelId, videoId, enabled, transcriptVersion, lang, email }),
    [channelId, videoId, enabled, transcriptVersion, lang, email]);
  const [data, setData] = useState<{ scope: typeof scope; value: VideoInsights }>();
  const [requested, setRequested] = useState<typeof scope>();
  const [retry, setRetry] = useState(0);
  const insights = data?.scope === scope && scope.enabled ? data.value : null;
  const active = requested === scope;
  useEffect(() => {
    if (answered && (insights?.status === "idle" || insights?.status === "generating")) {
      setRequested(scope);
    }
  }, [answered, scope, insights?.status]);

  const requestInsights = () => {
    if (insights?.status === "failed") {
      setData({ scope, value: { ...insights, status: "generating" } });
      setRetry((n) => n + 1);
    }
    setRequested(scope);
  };
  const setInsights = (value: VideoInsights) => {
    if (scope.transcriptVersion && scope.transcriptVersion !== value.transcriptVersion) return;
    // An unlock started before a navigation, sign-in or language change can settle last.
    setData((current) => current?.scope === scope ? { scope, value } : current);
  };

  useEffect(() => {
    const { channelId, videoId, enabled, transcriptVersion } = scope;
    if (!channelId || !videoId || !enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    const fail = () => {
      if (!cancelled) setData({ scope, value: { status: "failed", transcriptVersion } });
    };
    const load = async () => {
      try {
        const { data: value } = await api.getVideoInsights(channelId, videoId, !active);
        if (cancelled) return;
        if (value.status === "failed" || (active && value.status === "unavailable")) {
          fail();
          return;
        }
        if (value.status === "unavailable") return;
        if (transcriptVersion && value.transcriptVersion !== transcriptVersion) {
          fail();
          return;
        }
        setData({ scope, value });
        if (active && value.status === "generating") {
          // Back off for long videos. Never let an interrupted worker poll forever.
          if (++polls > 75) fail();
          else timer = setTimeout(load, Math.min(8000, 1500 + Math.floor(polls / 5) * 1000));
        }
      } catch {
        fail();
      }
    };
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scope, active, retry]);
  return { insights, setInsights, requestInsights };
}
