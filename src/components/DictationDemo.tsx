import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { gradeAnswer, GradeStatus, GradedToken } from "@/utils/grading";

// Sentences the demo plays, each with an answer that has a slip or two in it
const SAMPLES = [
  { lang: "EN", transcript: "The quick brown fox jumps over the lazy dog.", answer: "The quick brwn fox jumps over the lazy dog" },
  { lang: "日本語", transcript: "今日はいい天気ですね。", answer: "今日はいい天気でした" },
  { lang: "한국어", transcript: "천천히 다시 들어 보세요.", answer: "천천히 다시 들어 보세요" },
  { lang: "Español", transcript: "Escucha la frase otra vez.", answer: "Escucha la frace otra vez" },
];
// Graded the way the dictation page grades an answer
const GRADES = SAMPLES.map((sample) => gradeAnswer(sample.answer, sample.transcript));

// The answer's words, coloured like "Your Input" on the dictation page
const INPUT_MARK: Record<GradeStatus, string> = {
  correct: "text-green-600 dark:text-green-400",
  near: "text-yellow-600 dark:text-yellow-400 underline decoration-wavy underline-offset-4",
  missing: "text-red-600 dark:text-red-400",
  extra: "text-red-600 dark:text-red-400 line-through",
};
// The original's words: only what the answer got wrong stands out
const TRANSCRIPT_MARK: Record<GradeStatus, string> = {
  correct: "",
  near: "home-demo-mark bg-yellow-200/70 dark:bg-yellow-500/25",
  missing: "home-demo-mark bg-red-200/70 text-red-700 dark:bg-red-500/25 dark:text-red-300",
  extra: "home-demo-mark bg-red-200/70 text-red-700 dark:bg-red-500/25 dark:text-red-300",
};

// How tall each waveform bar peaks, as a share of the row
const PEAKS = [0.35, 0.6, 0.9, 0.5, 0.75, 1, 0.65, 0.4, 0.8, 0.55, 0.95, 0.45, 0.7, 0.3, 0.6, 0.85];

const LISTEN_MS = 1400;
const AFTER_TYPING_MS = 350;
const SHOW_GRADE_MS = 3200;

type Phase = "listening" | "typing" | "graded";
const PHASE_LABEL: Record<Phase, string> = {
  listening: "homeDemoListening",
  typing: "homeDemoTyping",
  graded: "homeDemoChecked",
};

// Words of a graded text, spaced the way the language writes them. Real spaces, so a long line wraps.
const Tokens: React.FC<{ tokens: GradedToken[]; spaced: boolean; marks: Record<GradeStatus, string> }> = ({
  tokens,
  spaced,
  marks,
}) => (
  <>
    {tokens.map((token, i) => (
      <React.Fragment key={i}>
        {spaced && i > 0 && " "}
        <span className={marks[token.status]}>{token.word}</span>
      </React.Fragment>
    ))}
  </>
);

// A small looping picture of a dictation under the home page intro, laid out like a sentence on the
// dictation page: the original stays hidden while it plays and the answer is typed below it, then
// both are marked and scored. It's decorative, so screen readers skip it; with reduced motion it
// shows the first sentence already graded.
const DictationDemo: React.FC = () => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState<{ index: number; phase: Phase; typed: number }>({
    index: 0,
    phase: "listening",
    typed: 0,
  });

  useEffect(() => {
    if (reduceMotion) return;
    const chars = Array.from(SAMPLES[step.index].answer);
    let delay: number;
    let next: typeof step;
    if (step.phase === "listening") {
      delay = LISTEN_MS;
      next = { ...step, phase: "typing" };
    } else if (step.phase === "typing" && step.typed < chars.length) {
      // CJK characters come slower than letters; a little unevenness reads as a person typing
      const spaced = SAMPLES[step.index].transcript.includes(" ");
      delay = (spaced ? 60 : 170) + (step.typed % 3) * 25;
      next = { ...step, typed: step.typed + 1 };
    } else if (step.phase === "typing") {
      delay = AFTER_TYPING_MS;
      next = { ...step, phase: "graded" };
    } else {
      delay = SHOW_GRADE_MS;
      next = { index: (step.index + 1) % SAMPLES.length, phase: "listening", typed: 0 };
    }
    const timer = setTimeout(() => setStep(next), delay);
    return () => clearTimeout(timer);
  }, [step, reduceMotion]);

  const { index, phase, typed } = reduceMotion
    ? { index: 0, phase: "graded" as Phase, typed: Infinity }
    : step;
  const sample = SAMPLES[index];
  const grade = GRADES[index];
  const spaced = sample.transcript.includes(" ");
  const graded = phase === "graded";

  return (
    <div className="home-demo" aria-hidden>
      <div className="home-demo-head">
        <span className="home-demo-wave" data-playing={phase === "listening"}>
          {PEAKS.map((peak, i) => (
            <span
              key={i}
              style={{ "--peak": peak, animationDelay: `${-i * 0.11}s` } as React.CSSProperties}
            />
          ))}
        </span>
        <span>{t(PHASE_LABEL[phase])}</span>
        {/* In the header rather than beside the answer, so a long answer never runs into it */}
        {graded && (
          <motion.span
            key={index}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15, type: "spring", stiffness: 380, damping: 22 }}
            className="home-demo-score"
          >
            {Math.round(grade.completionPercentage)}%
          </motion.span>
        )}
        <span className="home-demo-lang">{sample.lang}</span>
      </div>

      <motion.div
        key={index}
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="home-demo-rows"
      >
        <span className="home-demo-label">{t("homeDemoOriginal")}</span>
        <span className="home-demo-original" data-revealed={graded}>
          {graded ? <Tokens tokens={grade.transcriptResult} spaced={spaced} marks={TRANSCRIPT_MARK} /> : sample.transcript}
        </span>

        <span className="home-demo-label">{t("yourInput")}</span>
        <span className="home-demo-answer">
          {graded ? (
            <Tokens tokens={grade.originalInputResult} spaced={spaced} marks={INPUT_MARK} />
          ) : (
            <>
              {Array.from(sample.answer).slice(0, typed).join("")}
              <span className="home-caret" data-done={phase === "listening"} />
            </>
          )}
        </span>
      </motion.div>
    </div>
  );
};

export default DictationDemo;
