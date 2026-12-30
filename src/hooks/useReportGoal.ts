import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/api/api";
import type { ReportCounter } from "@/utils/listeningTypes";
import { reportGoal, type ReportGoal } from "@/utils/reportMetrics";

const REFRESH_MS = 20_000;

// The rail shows the progress of the last video practised, next to the way to the reports
let current: ReportGoal | null = null;
const listeners = new Set<() => void>();
const publish = (goal: ReportGoal | null) => {
  if (JSON.stringify(goal) === JSON.stringify(current)) return;
  current = goal;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const useLatestReportGoal = () => useSyncExternalStore(subscribe, () => current);

// What is still missing for the next listening report. `answered` counts the sentences of this video on screen,
// so it moves at once; the rest follows the server.
export function useReportGoal(channelId?: string, videoId?: string, answered = 0, enabled = true): ReportGoal | null {
  const [counter, setCounter] = useState<{ video: string; value: ReportCounter }>();
  const loaded = useRef({ video: "", at: 0 });
  const video = `${channelId}:${videoId}`;
  useEffect(() => {
    if (!enabled || !channelId || !videoId) return;
    let live = true;
    // The last answers are saved a moment after they appear
    const last = loaded.current.video === video ? loaded.current.at : 0;
    const wait = last ? Math.max(2_500, last + REFRESH_MS - Date.now()) : 0;
    const timer = window.setTimeout(() => {
      loaded.current = { video, at: Date.now() };
      api.getReportCounter(channelId, videoId).then(({ data }) => { if (live) setCounter({ video, value: data }); })
        .catch(() => { /* Only a hint: dictation goes on without it */ });
    }, wait);
    return () => { live = false; window.clearTimeout(timer); };
  }, [channelId, videoId, video, answered, enabled]);
  const goal = counter?.video === video ? reportGoal(counter.value, answered) : null;
  useEffect(() => { if (counter?.video === video) publish(goal); });
  return goal;
}
