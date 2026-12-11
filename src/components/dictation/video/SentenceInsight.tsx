import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseOutlined, LockOutlined, RobotOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { SentenceInsight, VideoInsights } from "@/utils/type";
import { SentenceDiagnosis } from "@/utils/weakPoints";
import { AI_CARD_CLASS, AiGlow, POPOVER_SPRING, QuotaDots, UpgradeLink } from "./InsightsPanel";

const isLocked = (insights: VideoInsights, index: number) =>
  insights.access!.sentenceLimit !== -1 && index >= insights.access!.sentenceLimit;

interface ButtonProps {
  insights: VideoInsights | null;
  index: number;
  active: boolean;
  onToggle: (anchor: HTMLElement) => void;
}

// Small AI button on a revealed subtitle; opens that sentence's analysis
export const SentenceInsightButton: React.FC<ButtonProps> = ({ insights, index, active, onToggle }) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  if (!insights?.access) return null;
  const locked = isLocked(insights, index);
  if (!locked && !insights.sentences?.[index]) return null;
  return (
    <motion.button
      type="button"
      data-sentence-insight-anchor
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={reduceMotion ? undefined : { scale: 1.12 }}
      whileTap={{ scale: 0.9 }}
      transition={POPOVER_SPRING}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(event.currentTarget);
      }}
      title={locked ? t("aiSentenceLockedTip", { limit: insights.access!.sentenceLimit }) : t("aiSentenceAnalysis")}
      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs border transition-colors ${
        active
          ? "bg-purple-600 border-purple-600 text-white dark:bg-purple-500 dark:border-purple-500"
          : "bg-white/80 border-purple-200 text-purple-600 hover:bg-purple-50 dark:bg-gray-900/60 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-900/50"
      } shadow-sm shadow-purple-500/20`}
    >
      {locked ? <LockOutlined /> : <RobotOutlined />}
    </motion.button>
  );
};

export interface SentenceInsightTarget {
  index: number;
  anchor: HTMLElement;
}

interface PopoverProps {
  insights: VideoInsights | null;
  target: SentenceInsightTarget | null;
  // The subtitle text of each sentence
  originals: string[];
  // How the user's answer to the open sentence went, if they answered it
  diagnosis?: SentenceDiagnosis | null;
  onClose: () => void;
}

const GAP = 10;
const MARGIN = 8;

// The analysis card, floating beside the button that opened it. Rendered in a portal so the
// scrolling subtitle list doesn't clip it; it follows the button when the list scrolls.
export const SentenceInsightPopover: React.FC<PopoverProps> = ({ insights, target, originals, diagnosis, onClose }) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; origin: string } | null>(null);

  useLayoutEffect(() => {
    if (!target) {
      setPosition(null);
      return;
    }
    let frame = 0;
    const place = () => {
      const rect = target.anchor.getBoundingClientRect();
      if (!target.anchor.isConnected || rect.bottom < 0 || rect.top > window.innerHeight) {
        onClose();
        return;
      }
      const width = cardRef.current?.offsetWidth || Math.min(360, window.innerWidth - 2 * MARGIN);
      const height = cardRef.current?.offsetHeight || 240;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Prefer the left of the button (the subtitles sit on the right); otherwise below it
      if (rect.left - GAP - width >= MARGIN) {
        const top = Math.min(Math.max(rect.top - 12, MARGIN), vh - height - MARGIN);
        setPosition({ top, left: rect.left - GAP - width, origin: "right top" });
      } else {
        const left = Math.min(Math.max(rect.right - width, MARGIN), vw - width - MARGIN);
        const below = rect.bottom + GAP + height <= vh - MARGIN;
        const top = below ? rect.bottom + GAP : Math.max(rect.top - GAP - height, MARGIN);
        setPosition({ top, left, origin: below ? "top right" : "bottom right" });
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    place();
    // Measure again once the card has rendered its real size
    schedule();
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onPointerDown = (event: PointerEvent) => {
      const node = event.target as Node;
      if (cardRef.current?.contains(node)) return;
      // The buttons toggle themselves
      if ((node as Element).closest?.("[data-sentence-insight-anchor]")) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [target, onClose]);

  const index = target?.index ?? -1;
  const locked = !!insights?.access && index >= 0 && isLocked(insights, index);
  const sentence = index >= 0 ? insights?.sentences?.[index] ?? null : null;
  const original = index >= 0 ? originals[index] : undefined;
  // Explained in the video's own language there is nothing to translate (older rows restated it)
  const showTranslation = !!sentence?.translation && insights?.language !== insights?.outputLanguage;
  const item = { hidden: { opacity: 0, y: reduceMotion ? 0 : 8 }, show: { opacity: 1, y: 0 } };

  return createPortal(
    <AnimatePresence>
      {target && insights && (
        <motion.div
          key={index}
          ref={cardRef}
          initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.7 }}
          animate={{ opacity: position ? 1 : 0, scale: 1 }}
          exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.7 }}
          transition={POPOVER_SPRING}
          style={{
            position: "fixed",
            top: position?.top ?? -9999,
            left: position?.left ?? -9999,
            transformOrigin: position?.origin ?? "right top",
          }}
          className={`z-[1000] w-[min(360px,calc(100vw-1rem))] ${AI_CARD_CLASS}`}
          onClick={(event) => event.stopPropagation()}
        >
          <AiGlow />
          <div className="relative">
            <div className="flex items-center justify-between px-3 pt-3">
              <span className="font-semibold text-purple-700 dark:text-purple-300">
                <RobotOutlined className="mr-1" />
                {t("aiSentenceAnalysis")}
                <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                  {t("aiSentenceNumber", { number: index + 1 })}
                </span>
              </span>
              <button
                onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center text-gray-500 hover:text-purple-700 hover:bg-purple-100 dark:text-gray-400 dark:hover:text-purple-200 dark:hover:bg-purple-900/60 transition-colors"
              >
                <CloseOutlined />
              </button>
            </div>
            <div className="px-3 py-3 max-h-[min(60vh,420px)] overflow-y-auto custom-scrollbar">
              {original && (
                <p className="mb-2 pl-2.5 border-l-2 border-purple-400 dark:border-purple-500 text-[15px] leading-relaxed text-gray-900 dark:text-gray-100">
                  {original}
                </p>
              )}
              {diagnosis && (locked || !sentence) && (
                <div className="mb-3">
                  <DiagnosisBlock diagnosis={diagnosis} sentence={null} />
                </div>
              )}
              {locked ? (
                <div className="space-y-3">
                  <p className="leading-relaxed text-gray-600 dark:text-gray-400">
                    <LockOutlined className="mr-1.5 text-purple-500" />
                    {t("aiSentenceTrialUsed", { limit: insights.access!.sentenceLimit })}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <QuotaDots used={insights.access!.sentenceLimit} limit={insights.access!.sentenceLimit} />
                      {t("aiSentenceTrialCount", { limit: insights.access!.sentenceLimit })}
                    </span>
                    <UpgradeLink />
                  </div>
                </div>
              ) : sentence ? (
                <motion.div
                  className="space-y-2"
                  initial="hidden"
                  animate="show"
                  transition={{ staggerChildren: 0.05, delayChildren: 0.08 }}
                >
                  {showTranslation && (
                    <motion.p variants={item} className="leading-relaxed text-gray-700 dark:text-gray-300">
                      <span className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5">
                        {t("sentenceMeaningLabel")}
                      </span>
                      {sentence.translation}
                    </motion.p>
                  )}
                  {diagnosis && (
                    <motion.div variants={item}>
                      <DiagnosisBlock diagnosis={diagnosis} sentence={sentence} />
                    </motion.div>
                  )}
                  {sentence.words.map((w) => (
                    <motion.div
                      key={w.word}
                      variants={item}
                      className="rounded-lg bg-purple-100/70 dark:bg-purple-900/40 px-2.5 py-1.5"
                    >
                      <span className="font-semibold text-purple-800 dark:text-purple-200">{w.word}</span>
                      {(w.ipa || w.reading) && (
                        <span className="text-gray-500 dark:text-gray-400 ml-1.5">{w.ipa || w.reading}</span>
                      )}
                      {w.pos && <span className="text-gray-500 dark:text-gray-400 ml-1.5">{w.pos}</span>}
                      <span className="ml-1.5">{w.meaning}</span>
                    </motion.div>
                  ))}
                  {sentence.note && (
                    <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
                      💡 {sentence.note}
                    </motion.p>
                  )}
                  {!insights.access!.full && (
                    // Free users see that this analysis is one of the trial's
                    <motion.p
                      variants={item}
                      className="flex items-center justify-between gap-2 pt-2 border-t border-purple-100 dark:border-purple-800/60 text-xs text-gray-500 dark:text-gray-400"
                    >
                      <span className="inline-flex items-center gap-2">
                        <QuotaDots used={index + 1} limit={insights.access!.sentenceLimit} />
                        {t("aiSentenceTrialNote", { number: index + 1, limit: insights.access!.sentenceLimit })}
                      </span>
                      <UpgradeLink label={t("upgradeShort")} />
                    </motion.p>
                  )}
                </motion.div>
              ) : null}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

const bareWord = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, "");

// The user's own answer to this sentence: how many words were left out or written wrong, each one in
// sentence order with what was written and the weak point it shows (and the AI's meaning when the
// analysis explains it), then one tip for the weak point that came up most. Worked out from the
// answer, no AI.
const DiagnosisBlock: React.FC<{ diagnosis: SentenceDiagnosis; sentence: SentenceInsight | null }> = ({
  diagnosis,
  sentence,
}) => {
  const { t } = useTranslation();
  const meaningOf = (word: string) =>
    sentence?.words.find((w) => bareWord(w.word) === word || (w.lemma && bareWord(w.lemma) === word))?.meaning;
  const perfect = diagnosis.score >= 100;
  const missed = diagnosis.words.filter((w) => w.missed).length;
  const wrong = diagnosis.words.length - missed;
  const tally = new Map<string, number>();
  diagnosis.words.forEach((w) => w.key && tally.set(w.key, (tally.get(w.key) ?? 0) + 1));
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40 px-2.5 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-gray-800 dark:text-gray-200">{t("sentenceDiagnosisTitle")}</span>
        <span className={perfect ? "text-green-600 dark:text-green-400" : "text-orange-600 dark:text-orange-400"}>
          {diagnosis.score}%
        </span>
      </div>
      {perfect ? (
        <p className="mt-1 text-gray-600 dark:text-gray-400">{t("sentenceDiagnosisPerfect")}</p>
      ) : (
        <>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {[
              missed > 0 && t("sentenceDiagnosisMissedCount", { count: missed }),
              wrong > 0 && t("sentenceDiagnosisWrongCount", { count: wrong }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ul className="mt-1.5 space-y-1">
            {diagnosis.words.map((w, i) => {
              const meaning = meaningOf(w.word);
              return (
                <li key={`${w.word}-${i}`} className="flex items-baseline gap-1.5 flex-wrap">
                  <span
                    className={`shrink-0 rounded px-1 text-xs ${
                      w.missed
                        ? "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                    }`}
                  >
                    {t(w.missed ? "sentenceDiagnosisMissedTag" : "sentenceDiagnosisWrongTag")}
                  </span>
                  <span className="font-medium text-gray-900 dark:text-gray-100">{w.word}</span>
                  {!w.missed && w.typed && (
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {t("sentenceDiagnosisTypedAs", { typed: w.typed })}
                    </span>
                  )}
                  {meaning && <span className="text-xs text-gray-500 dark:text-gray-400">{meaning}</span>}
                  {w.key && (
                    <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{t(`weakPoint_${w.key}`)}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {(top || diagnosis.fast) && (
            <div className="mt-2 pt-1.5 border-t border-gray-100 dark:border-gray-800 space-y-0.5 text-xs text-gray-600 dark:text-gray-400">
              {top && <p>💡 {t(`sentenceTip_${top}`)}</p>}
              {diagnosis.fast && <p>💡 {t("sentenceTip_fastSentences")}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
};
