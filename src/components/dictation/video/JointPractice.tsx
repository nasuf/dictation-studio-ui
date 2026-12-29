import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Spin, message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { coachEvent } from "@/utils/coach";
import { jointCandidates, jointFocus, newlyBlocked } from "@/utils/jointPractice";
import type { SemanticSession, TranscriptItem } from "@/utils/type";
import ClipPlayer from "./ClipPlayer";
import { SemanticSentenceBody } from "./SemanticSentence";
import { meaningUsedUp } from "@/utils/meaningQuota";

interface Props {
  channelId: string;
  videoId: string;
  transcript: TranscriptItem[];
  language?: string;
  version: string;
  revealed: number[];
  onClose: () => void;
  onSaved: () => void;
}

interface Draft {
  index: number;
  retelling: string;
  typed: string;
}

const primary = "glass-btn glass-btn-accent !px-4 !py-2 text-sm font-medium disabled:!opacity-50 disabled:!cursor-not-allowed";
const secondary = "glass-btn !px-3 !py-1.5 text-sm";
const muted = "text-xs leading-relaxed text-gray-600 dark:text-gray-400";

// The first step is locked before the second begins. No original, score or previous
// attempts are rendered until all the answers in this batch have been submitted.
function BlindBatch({ indexes, busy, onSubmit, transcript, videoId }: {
  indexes: number[];
  busy: boolean;
  onSubmit: (answers: Draft[]) => void;
  transcript: TranscriptItem[];
  videoId: string;
}) {
  const { t } = useTranslation();
  const [completed, setCompleted] = useState<Draft[]>([]);
  const [retelling, setRetelling] = useState("");
  const [input, setInput] = useState("");
  const index = indexes[completed.length];
  const last = completed.length + 1 === indexes.length;
  const advance = () => {
    if (!input.trim() || busy) return;
    if (!retelling) {
      setRetelling(input.trim());
    } else {
      const next = [...completed, { index, retelling, typed: input.trim() }];
      if (last) {
        onSubmit(next);
        return;
      }
      setCompleted(next);
      setRetelling("");
    }
    setInput("");
  };
  return (
    <div className="space-y-3">
      <div className={muted}>{completed.length + 1} / {indexes.length} · {t("aiSentenceNumber", { number: index + 1 })}</div>
      <ClipPlayer key={index} videoId={videoId} item={transcript[index]} />
      <label className="block space-y-2 text-sm font-medium">
        <span>{t(retelling ? "jointWrite" : "jointRetell")}</span>
        <textarea
          key={`${index}-${!!retelling}`}
          autoFocus
          rows={3}
          maxLength={1000}
          disabled={busy}
          spellCheck={false}
          autoCorrect="off"
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="block w-full resize-y rounded-lg border border-gray-300 bg-white p-3 font-normal text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={muted}>{t("jointBlind")}</span>
        <button type="button" className={primary} disabled={busy || !input.trim()} onClick={advance}>
          {busy ? <Spin size="small" /> : t(!retelling ? "jointLock" : last ? "jointSubmit" : "next")}
        </button>
      </div>
    </div>
  );
}

function Session({ channelId, videoId, transcript, language, version, revealed, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const [session, setSession] = useState<SemanticSession | null>(null);
  const [batch, setBatch] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [localAnswers, setLocalAnswers] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  const lock = useRef(false);
  const size = transcript.length;

  const accept = useCallback((next: SemanticSession) => {
    if (!version || next.transcriptVersion !== version || next.total !== size) {
      setError("jointVersion");
      setSession(null);
      setBatch([]);
      return false;
    }
    setSession((prev) => ({ ...next, seen: next.seen ?? prev?.seen }));
    setError("");
    return true;
  }, [size, version]);

  const load = useCallback(async () => {
    if (lock.current) return;
    const id = ++request.current;
    try {
      const response = await api.getSemanticSession(channelId, videoId, true);
      if (id === request.current) accept(response.data);
    } catch (e) {
      if (id === request.current) setError(errorKey(e));
    }
  }, [channelId, videoId, accept]);

  // Refused by a check that couldn't answer when the batch was submitted
  const shown = useRef<SemanticSession | null>(null);
  useEffect(() => {
    if (newlyBlocked(shown.current, session).length) message.warning(t("aiContentBlocked"), 6);
    shown.current = session;
  }, [session, t]);

  const invalidate = useCallback(() => { request.current++; }, []);
  useEffect(() => {
    load();
    return invalidate;
  }, [invalidate, load]);

  const saved = session?.answers.filter((a) => a.pairedScore != null && transcript[a.index]) ?? [];
  const scoring = saved.some((answer) => !answer.result && answer.scoring);
  useEffect(() => {
    if (!scoring || error || busy || batch.length) return;
    const poll = window.setTimeout(load, 2000);
    return () => window.clearTimeout(poll);
  }, [scoring, session, error, busy, batch.length, load]);

  const submit = async (drafts?: Draft[]) => {
    if (lock.current) return;
    lock.current = true;
    const id = ++request.current;
    setBusy(true);
    setError("");
    try {
      const response = drafts
        ? await api.submitJoint(channelId, videoId, version, drafts.map(({ index, retelling, typed }) => ({
          index, retelling, measurement: coachEvent(index, { ...transcript[index], language, userInput: typed }, false),
        })))
        : await api.retryJoint(channelId, videoId, version);
      if (id !== request.current || !accept(response.data)) return;
      if (drafts) {
        setLocalAnswers((prev) => ({ ...prev, ...Object.fromEntries(drafts.map((a) => [a.index, a.typed])) }));
        setSelected(drafts[0].index);
        setBatch([]);
      } else if (response.data.answers.some((a) => a.pairedScore != null && !a.result && !a.scoring) &&
                 !response.data.answers.some((a) => a.scoring)) {
        setError("jointCooldown");
      }
      onSaved();
    } catch (e) {
      if (id !== request.current) return;
      // A response can be lost after the server has already accepted the batch.
      // Read back before allowing a retry. Do not spend another inference on the same answers.
      const key = errorKey(e);
      if (drafts && key !== "jointDenied" && key !== "aiContentBlocked") {
        try {
          const { data }: { data: SemanticSession } = await api.getSemanticSession(channelId, videoId, true);
          if (id !== request.current || !accept(data)) return;
          const matched = drafts.every(({ index, retelling }) =>
            data.answers.some((a) => a.index === index && a.retelling === retelling && a.pairedScore != null));
          if (matched) {
            setLocalAnswers((prev) => ({ ...prev, ...Object.fromEntries(drafts.map((a) => [a.index, a.typed])) }));
            setSelected(drafts[0].index);
            setBatch([]);
            onSaved();
            return;
          }
          if (key === "jointVersion" || key === "jointConflict") setBatch([]);
        } catch { /* Preserve drafts for a manual retry on connection failure. */ }
      }
      if (id === request.current) setError(key);
    } finally {
      lock.current = false;
      if (id === request.current) setBusy(false);
    }
  };

  const eligible = session ? jointCandidates(transcript, version, revealed, session) : [];
  const review = saved.find((answer) => answer.index === selected) ?? saved[0];
  const canStart = !!session?.quota.canProceed && eligible.length > 0 && !busy;
  const quota = session?.quota;
  const active = batch.length > 0;
  const close = () => {
    if (busy) return;
    if (active) {
      Modal.confirm({ title: t("unsavedChangesContent"), okText: t("closeModal"), cancelText: t("cancel"), onOk: onClose });
    } else onClose();
  };

  return (
    <Modal
      open centered title={t("packCombinedTitle")} footer={null} width={660}
      onCancel={close} maskClosable={!active && !busy} keyboard={!busy} closable={!busy}
      styles={{ body: { maxHeight: "76vh", overflowY: "auto" } }}
    >
      <div className="space-y-3 pr-1 text-gray-900 dark:text-gray-100">
        {!session && !error && <Spin />}
        {error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-rose-700 dark:text-rose-300">
            {t(error)}
            {!active && <button type="button" className={secondary} onClick={load}>{t("aiSummaryRetry")}</button>}
          </div>
        )}
        {session && quota && (
          <>
            {!active && (
              <div className="space-y-2">
                {!review && <p className="text-sm">{t("packCombinedText")}</p>}
                <p className={muted}>
                  {t(quota.videoUnlocked ? "jointUnlocked" : "jointCharge", { left: Math.max(0, quota.limit - quota.used), limit: quota.limit })}
                </p>
                {!eligible.length ? !review && <p className={muted}>{t("jointNone")}</p> : !quota.canProceed ? (
                  <p className={muted}>{t(...meaningUsedUp(quota))}</p>
                ) : (
                  <button type="button" className={primary} disabled={!canStart} onClick={() => {
                    invalidate();
                    setBatch(eligible);
                    setError("");
                  }}>
                    {t("jointStart", { count: eligible.length })}
                  </button>
                )}
              </div>
            )}
            {!active && saved.length > 0 && (
              <div className="space-y-1.5 border-t border-gray-200 pt-3 dark:border-gray-700">
                <p className="text-sm font-semibold">{t("jointReview")}</p>
                <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                  {saved.map((answer) => (
                    <button
                      key={answer.index} type="button"
                      aria-pressed={review.index === answer.index}
                      className={`${secondary} ${review.index === answer.index ? "glass-btn-accent" : ""}`}
                      onClick={() => setSelected(answer.index)}
                    >
                      {t("aiSentenceNumber", { number: answer.index + 1 })}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {active ? (
              <BlindBatch indexes={batch} busy={busy} onSubmit={submit} videoId={videoId} transcript={transcript} />
            ) : review && (
              <div className="space-y-3 break-words">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm font-medium" aria-live="polite">
                  <span>{t("dictationMode_words")} · {review.pairedScore}%</span>
                  <span>{t("semanticMeaningScore")} · {review.result?.score ?? "…"}</span>
                </div>
                {review.result && review.pairedScore != null && (
                  <p className="rounded-lg bg-purple-50 p-3 text-sm leading-relaxed text-purple-900 dark:bg-purple-900/25 dark:text-purple-100">
                    {t(jointFocus(review.pairedScore, review.result.score))}
                  </p>
                )}
                {localAnswers[review.index] && (
                  <p className="text-sm">{t("summaryYouTyped")} · {localAnswers[review.index]}</p>
                )}
                <SemanticSentenceBody original={transcript[review.index].transcript} answer={review} waiting={false} />
                <ClipPlayer key={review.index} videoId={videoId} item={transcript[review.index]} />
                {!review.result && !review.scoring && (
                  <button type="button" disabled={busy} className={secondary} onClick={() => submit()}>
                    {t("aiSummaryRetry")}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

function errorKey(error: unknown) {
  const status = (error as { response?: { status?: number } })?.response?.status;
  if (status === 409) return "jointVersion";
  if (status === 403) return "jointDenied";
  if (status === 400) return "jointConflict";
  if (status === 422) return "aiContentBlocked";
  if (status === 429) return "jointCooldown";
  return "jointError";
}

export default function JointPractice(props: Props) {
  return <Session key={JSON.stringify([props.channelId, props.videoId, props.version])} {...props} />;
}
