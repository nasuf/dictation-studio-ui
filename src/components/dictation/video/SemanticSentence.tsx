import React from "react";
import { Spin } from "antd";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { SemanticAnswer, SemanticPointStatus, SemanticResult } from "@/utils/type";
import { jointFocus } from "@/utils/jointPractice";
import type { GradedToken } from "@/utils/grading";
import { GRADE_TEXT } from "@/utils/gradeStyles";
import { ScoreChip } from "./Widget";

const POINT_TONE: Record<SemanticPointStatus, string> = {
  covered: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  partial: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  missed: "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-300",
  wrong: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
};

// The analysis panel takes the score's colour (same thresholds as ScoreChip), so it reads as the
// AI's verdict rather than as more of the sentence text above it
const analysisTone = (score: number): string =>
  score >= 90
    ? "border-emerald-400 bg-emerald-50/70 dark:border-emerald-500/70 dark:bg-emerald-900/20"
    : score >= 60
    ? "border-amber-400 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-900/20"
    : "border-rose-400 bg-rose-50/70 dark:border-rose-500/70 dark:bg-rose-900/20";

// The words of the original behind a point understood only partly, or misunderstood
const CUE_TONE: Partial<Record<SemanticPointStatus, string>> = {
  partial: "bg-amber-100 decoration-amber-500 dark:bg-amber-500/20 dark:decoration-amber-400",
  wrong: "bg-rose-100 decoration-rose-500 dark:bg-rose-500/25 dark:decoration-rose-400",
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Where each cue sits in the original. The server gives a cue with straight apostrophes and single
// spaces, so those match any apostrophe and any run of spaces here; overlapping cues keep the first.
const cueRanges = (original: string, points: SemanticResult["points"]) => {
  const ranges: { start: number; end: number; status: SemanticPointStatus; text: string }[] = [];
  points.forEach((point) => {
    if (!point.cue || !CUE_TONE[point.status]) return;
    const pattern = escapeRegExp(point.cue).replace(/'/g, "['\u2018\u2019]").replace(/\s+/g, "\\s+");
    const match = new RegExp(pattern, "i").exec(original);
    if (!match) return;
    const start = match.index;
    const end = start + match[0].length;
    if (ranges.some((r) => start < r.end && end > r.start)) return;
    ranges.push({ start, end, status: point.status, text: point.text });
  });
  return ranges.sort((a, b) => a.start - b.start);
};

const HighlightedOriginal: React.FC<{ original: string; result: SemanticResult | null }> = ({ original, result }) => {
  const { t } = useTranslation();
  const ranges = result ? cueRanges(original, result.points) : [];
  if (!ranges.length) return <>{original}</>;
  const parts: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach((range) => {
    if (range.start > at) parts.push(original.slice(at, range.start));
    parts.push(
      <mark
        key={range.start}
        title={`${t(`semanticPoint_${range.status}`)} · ${range.text}`}
        className={`rounded-sm px-0.5 text-inherit underline decoration-2 underline-offset-4 ${CUE_TONE[range.status]}`}
      >
        {original.slice(range.start, range.end)}
      </mark>
    );
    at = range.end;
  });
  if (at < original.length) parts.push(original.slice(at));
  return <>{parts}</>;
};

export const SEMANTIC_DIMENSIONS = ["main_idea", "details", "accuracy"] as const;

// One retold sentence in semantic dictation: the original, the learner's retelling and, once the AI
// has scored it, the one-line feedback, the three grades and which meaning points were caught (the words
// behind a point caught only partly or misunderstood are marked in the original)
export const SemanticSentenceBody: React.FC<{ original: string; answer: SemanticAnswer; waiting: boolean; written?: { typed: GradedToken[]; original: GradedToken[] } }> = ({
  original,
  answer,
  waiting,
  written,
}) => {
  const { t } = useTranslation();
  const result = answer.result;
  const missed = written?.original.filter((word) => word.status === "missing").map((word) => word.word).join(" ");
  return (
    <div className="space-y-1.5">
      {/* The subtitle: the largest, darkest text of the three layers, with the words behind what was
          lost marked */}
      <p className="font-medium leading-relaxed text-gray-900 dark:text-gray-100">
        <HighlightedOriginal original={original} result={result} />
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        <span className="mr-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
          {t("semanticYourRetelling")}
        </span>
        {answer.retelling}
      </p>
      {/* The same sentence word for word, written before the original was shown */}
      {answer.pairedScore != null && (
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="mr-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
            {t("dictationMode_words")} · {answer.pairedScore}%
          </span>
          {written?.typed.map((word, i) => (
            <React.Fragment key={i}>
              <span className={GRADE_TEXT[word.status]}>{word.word}</span>{" "}
            </React.Fragment>
          ))}
          {missed && <span className="block text-red-600 dark:text-red-400">{t("sentenceDiagnosisMissedTag")} · {missed}</span>}
        </p>
      )}
      {result ? (
        <div className={`mt-2.5 space-y-2 rounded-r-lg border-l-[3px] px-3 py-2.5 ${analysisTone(result.score)}`}>
          <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <SparklesIcon className="h-3.5 w-3.5" />
            {t("semanticAnalysis")}
          </div>
          <p className="text-[13px] leading-relaxed text-gray-600 dark:text-gray-300">{result.feedback}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {result.points.map((point, i) => (
              <span key={`${point.text}-${i}`} className={`rounded px-1.5 py-0.5 ${POINT_TONE[point.status]}`}>
                {t(`semanticPoint_${point.status}`)} · {point.text}
              </span>
            ))}
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            {SEMANTIC_DIMENSIONS.map((key) => `${t(`semanticDimension_${key}`)} ${result[key]}/3`).join(" · ")}
          </p>
          {answer.pairedScore != null && (
            <p className="text-[13px] leading-relaxed text-indigo-800 dark:text-indigo-200">
              {t(jointFocus(answer.pairedScore, result.score))}
            </p>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          {answer.scoring && <Spin size="small" />}
          {answer.scoring ? t("semanticScoring") : waiting ? t("semanticWaiting") : t("semanticNotScored")}
        </p>
      )}
    </div>
  );
};

// The score next to a retold sentence: its 0-100 score once scored, a spinner while scoring
export const SemanticScore: React.FC<{ answer: SemanticAnswer }> = ({ answer }) =>
  answer.result ? (
    <ScoreChip percentage={answer.result.score} />
  ) : (
    <span className="w-7 h-7 flex items-center justify-center text-gray-400">
      {answer.scoring ? <Spin size="small" /> : "…"}
    </span>
  );
