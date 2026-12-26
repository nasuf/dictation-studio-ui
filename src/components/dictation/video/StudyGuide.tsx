import { useState } from "react";
import { PlayCircleOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { guideProgress, guideTime } from "@/utils/studyGuide";
import type { GuideCheck, VideoOverview } from "@/utils/type";
import AiNotice from "@/components/AiNotice";

const caption = "text-xs text-gray-500 dark:text-gray-400";
const tag = "rounded-md bg-purple-100/80 px-1.5 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-900/60 dark:text-purple-200";
const action = "inline-flex items-center gap-1 text-xs font-medium text-purple-700 dark:text-purple-300 hover:underline";

type Replay = (index: number) => void;

function Cue({ cue, onPlay }: { cue: GuideCheck; onPlay?: Replay }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1.5 rounded-xl border border-purple-100 bg-white/60 p-2.5 dark:border-purple-800 dark:bg-black/15">
      <div className="flex items-center justify-between gap-1.5">
        <span className={tag}>{t(`guideFocus_${cue.focus}`)}</span>
        {onPlay && (
          <button type="button" className={action} onClick={() => onPlay(cue.index)}>
            <PlayCircleOutlined />
            {guideTime(cue.start)} · {t("guideLine", { number: cue.index + 1 })}
          </button>
        )}
      </div>
      <p>{cue.question || t(cue.focus === "cloze" ? "guideCloze" : "guideRecall")}</p>
      {cue.focus === "cloze" && cue.quote && !open && (
        <p className="font-medium">{cue.example.split(cue.quote).join(" ____ ")}</p>
      )}
      <button type="button" className={action} aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? "guideHide" : "guideCheck")}
      </button>
      {open && (
        <div className="space-y-1 border-l-2 border-purple-300 pl-2">
          {cue.answer && <p>{cue.answer}</p>}
          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
            {cue.quote && cue.example.includes(cue.quote)
              ? cue.example.split(cue.quote).map((part, i) => (
                  <span key={i}>{i > 0 && <strong className="text-purple-700 dark:text-purple-300">{cue.quote}</strong>}{part}</span>
                ))
              : cue.example}
          </p>
        </div>
      )}
    </div>
  );
}

export default function StudyGuide({
  overview,
  answered,
  onPlay,
}: {
  overview: VideoOverview;
  answered: number[];
  onPlay?: Replay;
}) {
  const { t } = useTranslation();
  const { done, checks, complete, terms } = guideProgress(overview, answered);
  const [spoilers, setSpoilers] = useState(false);
  const showAll = complete || spoilers;
  const { metrics, difficulty } = overview;
  const level = difficulty?.cefr || difficulty?.jlpt || difficulty?.topik;
  const visibleChecks = showAll ? overview.checks ?? [] : checks;
  const visibleTerms = showAll ? overview.key_vocabulary ?? [] : terms;
  const focuses = [...new Set(overview.checks?.map((c) => c.focus) ?? [])];
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <strong>{t(showAll ? "guideAfter" : "guideBefore")}</strong>
          {level && <span className={tag}>{t("guideLevel", { level })}</span>}
          {overview.sentenceCount && <span className={caption}>{done.size} / {overview.sentenceCount}</span>}
        </div>
        {metrics && (
          <div className={caption}>
            {t(metrics.from_audio ? "guideMeasured" : "guideEstimated", { rate: metrics.wpm })}
            {" · "}{t("guideLength", { count: metrics.words_per_sentence })}
            {metrics.rare_ratio != null && <> · {t("guideRare", { percent: Math.round(metrics.rare_ratio * 100) })}</>}
          </div>
        )}
        {!showAll && (
          <>
            <p className="leading-relaxed">{t("guideTask")}</p>
            <div className="flex flex-wrap gap-1">{focuses.map((focus) =>
              <span key={focus} className={tag}>{t(`guideFocus_${focus}`)}</span>)}</div>
          </>
        )}
        {!complete && (
          <button type="button" className={action} onClick={() => setSpoilers(!spoilers)}>
            {t(spoilers ? "guideHideSpoilers" : "guideSpoilers")}
          </button>
        )}
      </div>
      {visibleChecks.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-semibold">{t("guideQuiz")}</h4>
          {visibleChecks.map((cue) => <Cue key={cue.index} cue={cue} onPlay={onPlay} />)}
        </div>
      )}
      {showAll && (
        <div className="space-y-1.5">
          <h4 className="font-semibold">{t("aiOverview")}</h4>
          <p className="leading-relaxed">{overview.summary}</p>
          {!!overview.topics?.length && <p className={caption}>{overview.topics.join(" · ")}</p>}
          {overview.guideVersion && difficulty?.reason && <p className={caption}>{difficulty.reason}</p>}
          {!!overview.listening_tips?.length && (
            <>
              <h4 className="font-semibold">{t("aiListeningTips")}</h4>
              <p className={caption}>{t("guideEvidence")}</p>
              <ul className="list-disc space-y-1 pl-5">
                {overview.listening_tips.map((tip, i) => <li key={i}>{tip}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
      {visibleTerms.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="font-semibold">{t("videoVocabulary")}</h4>
          {visibleTerms.map((v, i) => (
            <div key={i} className="rounded-lg bg-purple-100/70 px-2.5 py-1.5 dark:bg-purple-900/40">
              <strong className="text-purple-800 dark:text-purple-200">{v.word}</strong>
              <span className="ml-1.5">{v.meaning}</span>
              {v.example && v.index != null && onPlay && (
                <button type="button" className={`${action} mt-1 w-full text-left`} onClick={() => onPlay(v.index!)}>
                  <PlayCircleOutlined /> {guideTime(v.start)} {v.example}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <AiNotice />
    </div>
  );
}
