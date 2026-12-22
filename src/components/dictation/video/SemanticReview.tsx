import { useCallback, useEffect, useRef, useState } from "react";
import { Spin } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { Clip } from "@/utils/coach";
import type { SemanticResult } from "@/utils/type";
import { reviewError, scoredResult, watchSemanticReview, type SemanticReviewReceipt } from "@/utils/semanticReview";
import { SemanticSentenceBody } from "./SemanticSentence";

interface Props {
  clip: Clip;
  reportId?: number;
  last: boolean;
  onNext: (score: number) => void;
  onSkip?: () => void;
}

type Attempt = { retelling: string; result: SemanticResult };
const secondary = "glass-btn !px-3 !py-2 !text-sm";
const primary = "glass-btn glass-btn-accent !px-4 !py-2 !text-sm disabled:!opacity-50 disabled:!cursor-not-allowed";

// Mounted once per clip. The original, previous score and grading feedback stay hidden while
// answering. Each check is explicitly requested. The parent counts just the last accepted score.
export default function SemanticReview({ clip, reportId, last, onNext, onSkip }: Props) {
  const { t } = useTranslation();
  const source = clip.reportId ?? reportId;
  const [text, setText] = useState("");
  const [attemptsLeft, setLeft] = useState(clip.attemptsLeft);
  const [phase, setPhase] = useState<"editing" | "submitting" | "pending" | "paused" | "ready">("editing");
  const [notice, setNotice] = useState("");
  const [receiptId, setReceiptId] = useState<number>();
  const [accepted, setAccepted] = useState<Attempt>();
  const sent = useRef("");
  const lock = useRef(false);
  const mounted = useRef(true);
  const canSubmit = !!source && notice !== "reviewAccessDenied" && notice !== "reviewStale";
  const busy = phase === "submitting" || phase === "pending";
  const showScore = phase === "ready" && accepted;
  const cachedText = !!accepted && accepted.retelling === text.trim();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const receive = useCallback((receipt: SemanticReviewReceipt) => {
    if (!mounted.current) return;
    const result = scoredResult(receipt);
    if (Number.isInteger(receipt.attemptsLeft)) setLeft(receipt.attemptsLeft);
    if (result) {
      setAccepted({ retelling: sent.current, result });
      setPhase("ready");
    } else if (receipt.status === "pending" && Number.isSafeInteger(receipt.id) && receipt.id > 0) {
      setReceiptId(receipt.id);
      setPhase("pending");
    } else {
      setNotice("reviewScoringFailed");
      setPhase("editing");
    }
  }, []);

  useEffect(() => {
    if (phase !== "pending" || !receiptId) return;
    return watchSemanticReview(receiptId, {
      visibility: document,
      read: async (id) => (await api.getSemanticReview(id)).data,
      onResult: receive,
      onPause: (error) => {
        const key = reviewError(error);
        const blocked = key === "reviewAccessDenied" || key === "reviewStale";
        setNotice(blocked ? key : "reviewWaiting");
        setPhase(blocked ? "editing" : "paused");
      },
    });
  }, [phase, receiptId, receive]);

  const submit = async () => {
    if (!source || lock.current || busy || !canSubmit || !text.trim()) return;
    setNotice("");
    if (phase === "paused") {
      setPhase("pending");
      return;
    }
    if (cachedText) {
      setPhase("ready");
      return;
    }
    // The server may still return a saved score when the current allowance is zero.
    lock.current = true;
    sent.current = text.trim();
    setPhase("submitting");
    try {
      const { data } = await api.submitSemanticReview(source, clip, sent.current);
      receive(data);
    } catch (error) {
      if (!mounted.current) return;
      const key = reviewError(error);
      if (key === "reviewSentenceLimit") setLeft(0);
      setNotice(key);
      setPhase("editing");
    } finally {
      lock.current = false;
    }
  };

  return (
    <div className="space-y-3 break-words text-sm text-slate-900 dark:text-slate-100">
      {showScore ? (
        <div className="space-y-2 rounded-xl bg-indigo-500/5 p-3" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              {t("semanticMeaningScore")} · {accepted.result.score}/100
            </span>
            {clip.previousScore != null && <span className="text-xs">{t("reviewPrevious", { score: clip.previousScore })}</span>}
          </div>
          <SemanticSentenceBody original={clip.transcript} waiting={false}
            answer={{ index: clip.index, retelling: accepted.retelling, result: accepted.result, attempts: 1, scoring: false }} />
        </div>
      ) : (
        <>
          <label className="block space-y-1.5">
            <span className="font-medium">{t("reviewInstruction")}</span>
            <textarea autoFocus rows={3} maxLength={1000} value={text}
              className="block w-full rounded-xl border border-slate-300 bg-white p-3 text-base disabled:opacity-70 dark:border-slate-600 dark:bg-slate-800"
              disabled={busy || phase === "paused" || !canSubmit}
              onChange={(e) => { setText(e.target.value); setNotice(""); }}
              placeholder={t("reviewPlaceholder")}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submit();
                }
              }} />
          </label>
          {busy && <div role="status" className="flex items-center gap-2"><Spin size="small" />{t("reviewPending")}</div>}
          {(notice || !source) && <p role="alert" className="text-amber-800 dark:text-amber-300">{t(notice || "reviewStale")}</p>}
        </>
      )}
      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        {attemptsLeft !== undefined && <strong className="mr-1">
          {attemptsLeft > 0 ? t("reviewLeft", { count: attemptsLeft }) : t("reviewCachedOnly")}
        </strong>}
        {t("reviewCredits")}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {showScore ? (
          <>
            <button type="button" className={secondary} onClick={() => { setText(""); setPhase("editing"); }}>
              {t("reviewAgain")}
            </button>
            <button type="button" className={primary} onClick={() => onNext(accepted.result.score)}>
              {t(last ? "coachFinish" : "coachNext")}
            </button>
          </>
        ) : (
          <>
            {accepted && !cachedText && !busy && phase !== "paused" && (
              <button type="button" className={secondary} onClick={() => { setNotice(""); setPhase("ready"); }}>
                {t("reviewShowScore")}
              </button>
            )}
            {!accepted && onSkip && !busy && <button type="button" className={secondary} onClick={onSkip}>{t("coachSkip")}</button>}
            {canSubmit && <button type="button" className={primary} disabled={busy || !text.trim()} onClick={submit}>
              {t(phase === "paused" ? "reviewCheckStatus" : cachedText ? "reviewShowScore" : "reviewSubmit")}
            </button>}
          </>
        )}
      </div>
    </div>
  );
}
