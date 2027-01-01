import { useEffect, useRef, useSyncExternalStore } from "react";
import { api } from "@/api/api";
import type { ReportCounter } from "@/utils/listeningTypes";
import { reportGoal, type ReportGoal } from "@/utils/reportMetrics";

const REFRESH_MS = 20_000;

// The rail shows the progress of the last video practised, or after signing in that of the language practised last
let current: ReportGoal | null = null;
let counter: { channelId?: string; videoId?: string; value: ReportCounter } | null = null;
let account: string | undefined;
const listeners = new Set<() => void>();
const load = (channelId: string | undefined, videoId: string | undefined, wanted: () => boolean) =>
  api.getReportCounter(channelId, videoId).then(({ data }) => {
    if (!wanted()) return false;
    counter = { channelId, videoId, value: data };
    listeners.forEach((listener) => listener());
    return true;
  }).catch(() => false /* Only a hint: dictation goes on without it */);
const publish = (goal: ReportGoal | null) => {
  if (JSON.stringify(goal) === JSON.stringify(current)) return;
  current = goal;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export function useLatestReportGoal(email?: string) {
  useEffect(() => {
    if (email === account) return;
    account = email;
    counter = null;
    publish(null);
    if (!email) return;
    // A video opened meanwhile knows more
    void load(undefined, undefined, () => account === email && !counter).then((done) => {
      if (done && counter) publish(reportGoal(counter.value, 0));
    });
  }, [email]);
  return useSyncExternalStore(subscribe, () => current);
}

// A report was written or read: the count towards the next one starts, also away from the video
export function refreshReportGoal() {
  const last = counter;
  if (!last) return;
  void load(last.channelId, last.videoId, () => counter === last).then((done) => {
    if (done && counter) publish(reportGoal(counter.value, 0));
  });
}

// What is still missing for the next listening report. `answered` counts the sentences of this video on screen,
// so it moves at once; the rest follows the server.
export function useReportGoal(channelId?: string, videoId?: string, answered = 0, enabled = true): ReportGoal | null {
  const latest = useSyncExternalStore(subscribe, () => counter);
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
      void load(channelId, videoId, () => live);
    }, wait);
    return () => { live = false; window.clearTimeout(timer); };
  }, [channelId, videoId, video, answered, enabled]);
  const here = enabled && !!latest && latest.channelId === channelId && latest.videoId === videoId;
  const goal = here ? reportGoal(latest.value, answered) : null;
  useEffect(() => { if (here) publish(goal); });
  return goal;
}
