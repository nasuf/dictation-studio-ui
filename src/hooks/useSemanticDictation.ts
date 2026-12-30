import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { useExplanationLanguage } from "./useExplanationLanguage";
import { REPORTS_CHANGED } from "@/utils/reportBadge";
import { newlyBlocked } from "@/utils/jointPractice";
import type { Measurement } from "@/utils/coach";
import { SemanticSession, AiQuota } from "@/utils/type";
import { meaningUsedUp } from "@/utils/meaningQuota";
import { formatTimestamp } from "@/utils/util";

// While a batch is being scored or the summary written (about ten seconds each), check again this often
const POLL_MS = 2000;

// The user's semantic dictation of a video: their retellings with the AI scores, and the overall
// summary. Retellings are stored as they are sent; the server scores them five at a time in the
// background, so this polls while a batch or the summary is being worked on, or a retelling is being
// checked: one that is refused leaves the answers again, with a message.
export function useSemanticDictation(channelId?: string, videoId?: string, enabled = true, transcriptVersion?: string) {
  const { t } = useTranslation();
  const [session, setSession] = useState<SemanticSession | null>(null);
  const [loading, setLoading] = useState(false);
  const keyRef = useRef("");
  // This video's answers sent, and still being saved: a session read before the latest one was stored
  // would hide it again
  const savesRef = useRef({ sent: 0, saving: 0 });
  const explanationLanguage = useExplanationLanguage();
  const key = `${channelId}:${videoId}:${transcriptVersion ?? ""}:${explanationLanguage}`;
  const receive = useCallback((response: { data: SemanticSession }) => {
    if (keyRef.current !== key) return;
    if (transcriptVersion && response.data.transcriptVersion !== transcriptVersion) return;
    setSession(response.data);
  }, [key, transcriptVersion]);

  const load = useCallback(() => {
    if (!channelId || !videoId) return Promise.resolve();
    const saves = savesRef.current;
    const sent = saves.sent;
    return api
      .getSemanticSession(channelId, videoId)
      .then((response) => {
        if (sent === saves.sent && !saves.saving) receive(response);
      })
      .catch(() => undefined);
  }, [channelId, videoId, receive]);

  useEffect(() => {
    setSession(null);
    keyRef.current = enabled ? key : "";
    savesRef.current = { sent: 0, saving: 0 };
    if (!channelId || !videoId || !enabled) return;
    setLoading(true);
    load().finally(() => { if (keyRef.current === key) setLoading(false); });
    return () => { keyRef.current = ""; };
  }, [channelId, videoId, enabled, key, load]);

  // A scoring worker can qualify a meaning-only stage after the answer request
  // has already returned. Recheck the badge once when the batch settles.
  const scoring = !!session?.answers.some(answer => answer.scoring);
  const priorBatch = useRef<string>();
  useEffect(() => {
    if (enabled && session && !scoring && priorBatch.current === key) {
      window.dispatchEvent(new Event(REPORTS_CHANGED));
    }
    priorBatch.current = enabled && scoring ? key : undefined;
  }, [enabled, key, scoring, session]);

  const busy = !!session && (session.answers.some((a) => a.scoring || a.checking) || session.summary?.status === "generating");
  useEffect(() => {
    if (!busy || !enabled) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [busy, enabled, load]);

  const shown = useRef<SemanticSession | null>(null);
  useEffect(() => {
    newlyBlocked(shown.current, session).forEach((index) =>
      message.warning(`${t("aiSentenceNumber", { number: index + 1 })} · ${t("aiContentBlocked")}`, 6));
    shown.current = session;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const failed = (error: {
    response?: { status?: number; data?: { error?: string; quota?: SemanticSession["quota"]; summaryQuota?: AiQuota } };
  }) => {
    const data = error?.response?.data;
    if (error?.response?.status === 403 && data?.quota) {
      setSession((prev) => (prev ? { ...prev, quota: { ...prev.quota, ...data.quota } } : prev));
      message.warning(t(...meaningUsedUp(data.quota)));
    } else if (error?.response?.status === 403 && data?.summaryQuota) {
      const { period, limit, resetsAt } = data.summaryQuota;
      message.warning(t(period === "month" ? "aiSummaryQuotaUsed" : "aiSummaryTrialUsed", { limit, date: formatTimestamp(resetsAt, "date") }));
    } else if (error?.response?.status === 400 && /too many times/.test(data?.error ?? "")) {
      message.warning(t("semanticTooManyAttempts", { max: session?.maxAttempts ?? 3 }));
    } else if (error?.response?.status === 422) {
      message.warning(t("aiContentBlocked"));
    } else {
      message.error(t("semanticSaveFailed"));
    }
  };

  // Shown straight away, waiting for its score; the server's copy replaces it. written: the same sentence
  // word for word, when both were answered before the original was shown.
  const submit = (index: number, retelling: string, written?: Measurement) => {
    if (!channelId || !videoId || !retelling.trim()) return;
    const previous = session;
    setSession((prev) => {
      if (!prev) return prev;
      const kept = prev.answers.filter((a) => a.index !== index);
      const old = prev.answers.find((a) => a.index === index);
      const same = old?.retelling === retelling.trim();
      const answer = same
        ? old!
        : { index, retelling: retelling.trim(), attempts: (old?.attempts ?? 0) + 1, result: null, scoring: false, pairedScore: written?.score };
      return { ...prev, answers: [...kept, answer].sort((a, b) => a.index - b.index) };
    });
    const saves = savesRef.current;
    saves.sent++;
    saves.saving++;
    const save = () => api.saveSemanticAnswer(channelId, videoId, index, retelling, transcriptVersion);
    const request = written && transcriptVersion
      ? api.submitJoint(channelId, videoId, transcriptVersion, [{ index, retelling: retelling.trim(), measurement: written }])
        // The original was seen elsewhere: the two scores can't be compared, but the retelling still counts
        .catch((error) => { if (error?.response?.status === 400) return save(); throw error; })
      : save();
    return request
      .then(receive)
      .catch((error) => {
        if (keyRef.current !== key) return;
        setSession(previous);
        failed(error);
        if (!previous) load();
      })
      .finally(() => { saves.saving--; });
  };

  const requestSummary = () => {
    if (!channelId || !videoId) return;
    setSession((prev) =>
      prev ? { ...prev, summary: { content: null, scored: 0, ...prev.summary, status: "generating" } } : prev
    );
    api
      .requestSemanticSummary(channelId, videoId)
      .then(receive)
      .catch((error) => {
        if (keyRef.current !== key) return;
        load();
        failed(error);
      });
  };

  return { session, loading, submit, requestSummary, reload: load };
}
