import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseOutlined, LockOutlined, RobotOutlined, SoundOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { SentenceInsight, VideoInsights } from "@/utils/type";
import { isEuropean } from "@/utils/europeanLanguages";
import { type SentenceDiagnosis, tipKey } from "@/utils/weakPoints";
import { AI_CARD_CLASS, AiGlow, POPOVER_SPRING, QuotaDots, UpgradeLink } from "./InsightsPanel";
import AiNotice from "@/components/AiNotice";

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
  // The video's language
  language?: string;
  onReplay?: (slow: boolean) => void;
  onPractice?: () => void;
  onClose: () => void;
}

const GAP = 10;
const MARGIN = 8;

// The analysis card, floating beside the button that opened it. Rendered in a portal so the
// scrolling subtitle list doesn't clip it; it follows the button when the list scrolls.
export const SentenceInsightPopover: React.FC<PopoverProps> = ({
  insights, target, originals, diagnosis, language, onReplay, onPractice, onClose,
}) => {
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
  const sentence = !locked && index >= 0 ? insights?.sentences?.[index] ?? null : null;
  const original = index >= 0 ? originals[index] : undefined;
  // Never substitute a model paraphrase or reordered text for the subtitle.
  const chunks = sentence?.chunks && sentence.chunks.length > 1 &&
    sentence.chunks.join("").replace(/\s/g, "") === original?.replace(/\s/g, "") ? sentence.chunks : null;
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
                type="button"
                aria-label={t("sentenceClose")}
                onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center text-gray-500 hover:text-purple-700 hover:bg-purple-100 dark:text-gray-400 dark:hover:text-purple-200 dark:hover:bg-purple-900/60 transition-colors"
              >
                <CloseOutlined />
              </button>
            </div>
            <div className="px-3 py-3 max-h-[min(65vh,480px)] overflow-y-auto custom-scrollbar break-words">
              {original && (
                <p className="mb-2 pl-2.5 border-l-2 border-purple-400 dark:border-purple-500 text-[15px] leading-relaxed text-gray-900 dark:text-gray-100">
                  {chunks ? (
                    <>
                      <span className="sr-only">{original}</span>
                      <span aria-hidden="true">
                        {chunks.map((chunk, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && <span className="px-1 text-purple-500 dark:text-purple-300">/</span>}
                            {chunk}
                          </React.Fragment>
                        ))}
                      </span>
                    </>
                  ) : original}
                </p>
              )}
              {(onReplay || (onPractice && diagnosis && !locked)) && (
                <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                  {onReplay && (
                    <>
                      <button type="button" onClick={() => onReplay(false)} className="glass-btn !px-2 !py-1 gap-1">
                        <SoundOutlined aria-hidden="true" /> {t("sentenceReplay")}
                      </button>
                      <button type="button" onClick={() => onReplay(true)} className="glass-btn !px-2 !py-1">
                        {t("sentenceReplaySlow")}
                      </button>
                    </>
                  )}
                  {onPractice && diagnosis && !locked && (
                    <button
                      type="button"
                      onClick={onPractice}
                      className="glass-btn glass-btn-accent !px-2.5 !py-1"
                    >
                      {t("sentencePractice")}
                    </button>
                  )}
                </div>
              )}
              {diagnosis && (
                <div className="mb-3">
                  <DiagnosisBlock diagnosis={diagnosis} sentence={sentence} language={language} />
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
                  {(["listening", "expression"] as const).map((kind) => {
                    const point = sentence[kind];
                    if (!point?.quote || !point.tip || !original?.includes(point.quote)) return null;
                    return (
                      <motion.div key={kind} variants={item} className="text-sm leading-relaxed">
                        <p className="text-xs font-medium text-purple-700 dark:text-purple-300">
                          {t(kind === "listening" ? "sentenceListening" : "sentenceExpression")}
                        </p>
                        <p className="font-semibold text-gray-900 dark:text-gray-100">{point.quote}</p>
                        <p className="text-gray-700 dark:text-gray-300">{point.tip}</p>
                      </motion.div>
                    );
                  })}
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
                      {w.collocation && w.collocation !== w.word && original?.includes(w.collocation) && (
                        <p className="mt-1 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                          <span className="font-medium text-purple-700 dark:text-purple-300">{t("sentenceCollocation")}</span>{" "}
                          {w.collocation}
                        </p>
                      )}
                      {w.contrast && (
                        <p className="mt-1 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                          <span className="font-medium text-purple-700 dark:text-purple-300">{t("sentenceContrast")}</span>{" "}
                          {w.contrast}
                        </p>
                      )}
                    </motion.div>
                  ))}
                  {sentence.note && (
                    <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
                      💡 {sentence.note}
                    </motion.p>
                  )}
                  <motion.div variants={item}>
                    <AiNotice />
                  </motion.div>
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

// Compare the actual text first. The strongest contrast determines the listening task.
const DiagnosisBlock: React.FC<{ diagnosis: SentenceDiagnosis; sentence: SentenceInsight | null; language?: string }> = ({
  diagnosis,
  sentence,
  language,
}) => {
  const { t } = useTranslation();
  const meaningOf = (word: string) =>
    sentence?.words.find((w) => bareWord(w.word) === bareWord(word) || (w.lemma && bareWord(w.lemma) === bareWord(word)))?.meaning;
  const { words } = diagnosis;
  const priority = words.find((w) => w.impact) ?? words.find((w) => w.key) ?? words[0];
  // The -teen and -ty advice is about English numbers
  const teenOrTy = !isEuropean(language) && priority?.key === "numbers" && [priority.word, priority.typed].some((value) => /(?:teen|ty)$/.test(value ?? ""));
  const tip = teenOrTy ? "sentenceTip_teenTy" : priority?.key ? tipKey(priority.key, language) : "sentenceTip_compare";
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40 px-2.5 py-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-gray-800 dark:text-gray-200">{t("sentenceDiagnosisTitle")}</span>
        <span className={words.length ? "text-orange-600 dark:text-orange-400" : "text-green-600 dark:text-green-400"}>
          {diagnosis.score}%
        </span>
      </div>
      {!words.length ? (
        <p className="mt-1 text-gray-600 dark:text-gray-400">{t("sentenceDiagnosisPerfect")}</p>
      ) : (
        <>
          <ul className="mt-1.5 space-y-1.5">
            {words.map((w, i) => {
              const meaning = w.kind === "extra" ? null : meaningOf(w.word);
              return (
                <li key={i} className="text-xs text-gray-600 dark:text-gray-300">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="rounded px-1 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                      {t(`sentenceEdit_${w.kind}`)}
                    </span>
                    {w.typed && (
                      <span className="text-sm text-rose-700 dark:text-rose-300">
                        <span className="sr-only">{t("summaryYouTyped")} </span>
                        {w.typed}
                      </span>
                    )}
                    {w.typed && w.kind !== "extra" && <span aria-hidden="true">→</span>}
                    {w.kind !== "extra" && (
                      <strong className="text-sm text-gray-900 dark:text-gray-100">
                        <span className="sr-only">{t("sentenceOriginal")} </span>
                        {w.word}
                      </strong>
                    )}
                    {w.key && <span className="ml-auto">{t(`weakPoint_${w.key}`)}</span>}
                  </div>
                  {meaning && <p className="mt-0.5">{meaning}</p>}
                </li>
              );
            })}
          </ul>
          <div className="mt-2 pt-1.5 border-t border-gray-100 dark:border-gray-800 space-y-1 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
            {priority.impact && (
              <p className="font-medium text-amber-800 dark:text-amber-300">
                {t("sentenceImpact", { word: priority.word })}
              </p>
            )}
            <p>{t(tip)}</p>
            {diagnosis.fast && <p>{t("sentenceTip_fastSentences")}</p>}
          </div>
        </>
      )}
    </div>
  );
};
