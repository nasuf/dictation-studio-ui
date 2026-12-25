import { useCallback, useEffect, useRef, useState } from "react";
import { message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { useExplanationLanguage } from "./useExplanationLanguage";
import { REPORTS_CHANGED } from "@/utils/reportBadge";
import { SemanticSession } from "@/utils/type";

// While a batch is being scored or the summary written (about ten seconds each), check again this often
const POLL_MS = 2000;

// The user's semantic dictation of a video: their retellings with the AI scores, and the overall
// summary. Retellings are stored as they are sent; the server scores them five at a time in the
// background, so this polls while a batch or the summary is being worked on.
export function useSemanticDictation(channelId?: string, videoId?: string, enabled = true, transcriptVersion?: string) {
  const { t } = useTranslation();
  const [session, setSession] = useState<SemanticSession | null>(null);
  const [loading, setLoading] = useState(false);
  const keyRef = useRef("");
  const explanationLanguage = useExplanationLanguage();
  const key = `${channelId}:${videoId}:${transcriptVersion ?? ""}:${explanationLanguage}`;
  const receive = useCallback((response: { data: SemanticSession }) => {
    if (keyRef.current !== key) return;
    if (transcriptVersion && response.data.transcriptVersion !== transcriptVersion) return;
    setSession(response.data);
  }, [key, transcriptVersion]);

  const load = useCallback(() => {
    if (!channelId || !videoId) return Promise.resolve();
    return api
      .getSemanticSession(channelId, videoId)
      .then(receive)
      .catch(() => undefined);
  }, [channelId, videoId, receive]);

  useEffect(() => {
    setSession(null);
    keyRef.current = enabled ? key : "";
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

  const busy = !!session && (session.answers.some((a) => a.scoring) || session.summary?.status === "generating");
  useEffect(() => {
    if (!busy || !enabled) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [busy, enabled, load]);

  const failed = (error: {
    response?: { status?: number; data?: { error?: string; quota?: SemanticSession["quota"] } };
  }) => {
    const data = error?.response?.data;
    if (error?.response?.status === 403 && data?.quota) {
      setSession((prev) => (prev ? { ...prev, quota: { ...prev.quota, ...data.quota } } : prev));
      message.warning(t("semanticQuotaUsed", { limit: data.quota.limit }));
    } else if (error?.response?.status === 400 && /too many times/.test(data?.error ?? "")) {
      message.warning(t("semanticTooManyAttempts", { max: session?.maxAttempts ?? 3 }));
    } else if (error?.response?.status === 422) {
      message.warning(t("aiContentBlocked"));
    } else {
      message.error(t("semanticSaveFailed"));
    }
  };

  // Shown straight away, waiting for its score; the server's copy replaces it
  const submit = (index: number, retelling: string) => {
    if (!channelId || !videoId || !retelling.trim()) return;
    const previous = session;
    setSession((prev) => {
      if (!prev) return prev;
      const kept = prev.answers.filter((a) => a.index !== index);
      const old = prev.answers.find((a) => a.index === index);
      const same = old?.retelling === retelling.trim();
      const answer = same
        ? old!
        : { index, retelling: retelling.trim(), attempts: (old?.attempts ?? 0) + 1, result: null, scoring: false };
      return { ...prev, answers: [...kept, answer].sort((a, b) => a.index - b.index) };
    });
    api
      .saveSemanticAnswer(channelId, videoId, index, retelling, transcriptVersion)
      .then(receive)
      .catch((error) => {
        if (keyRef.current !== key) return;
        setSession(previous);
        failed(error);
      });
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
