import { useTranslation } from "react-i18next";
import type { DictationLevel, LevelEstimate } from "@/utils/listeningTypes";

const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";

// The level after each of the last videos, with the range it is likely in
function History({ points }: { points: (LevelEstimate & { videos: number })[] }) {
  const { t } = useTranslation();
  const lowest = Math.max(0, Math.floor(Math.min(...points.map((p) => p.low)) / 10) * 10);
  const x = (i: number) => 4 + i * 192 / (points.length - 1);
  const y = (value: number) => 52 - (value - lowest) / (100 - lowest) * 46;
  const line = (key: "low" | "score" | "high") => points.map((p, i) => `${x(i)},${y(p[key])}`);
  const last = points.length - 1;
  return (
    <figure className="w-full max-w-[220px]">
      <svg viewBox="0 0 200 58" role="img" className="w-full text-indigo-600 dark:text-indigo-400"
        aria-label={t("reportLevelHistory", { from: points[0].score, to: points[last].score })}>
        <polygon points={[...line("high"), ...line("low").reverse()].join(" ")} fill="currentColor" fillOpacity=".14" />
        <polyline points={line("score").join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <circle cx={x(last)} cy={y(points[last].score)} r="3.5" fill="currentColor" />
      </svg>
      <figcaption className={`flex justify-between ${muted}`}>
        <span>{t("reportStage", { count: points[0].videos })}</span><span>{t("reportStage", { count: points[last].videos })}</span>
      </figcaption>
    </figure>
  );
}

// Where the learner stands today, over all their videos and whatever the difficulty of each
export default function LevelCard({ level }: { level?: DictationLevel | null }) {
  const { t } = useTranslation();
  const others = level?.settled ? level.levels.filter((item) => item.level !== level.level) : [];
  return (
    <div>
      <h2 className="font-semibold">{t("reportLevel")}</h2>
      {!level?.settled ? (
        <p className={`mt-1 ${muted}`}>{level ? t("reportLevelUnsettled", { videos: level.videos, sentences: level.sentences }) : t("reportLevelNone")}</p>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div>
              <p className="text-sm">{t("reportLevelAt", { level: level.level })}</p>
              <p className="text-3xl font-semibold tracking-tight tabular-nums text-indigo-700 dark:text-indigo-300">{level.score}%</p>
              <p className={`tabular-nums ${muted}`}>{t("reportLevelRange", { low: level.low, high: level.high })}</p>
            </div>
            {level.history.length > 1 && <History points={level.history} />}
          </div>
          {!!others.length && <ul className="mt-2 flex flex-wrap items-center gap-1.5">
            <li className={muted}>{t("reportLevelOthers")}</li>
            {others.map((item) => (
              <li key={item.level} className="rounded-md bg-slate-500/10 px-2 py-0.5 text-xs tabular-nums">
                {t("difficultyLevel", { level: item.level })} · {item.score}%
              </li>
            ))}
          </ul>}
          <p className={`mt-2 ${muted}`}>{level.early && t("reportLevelEarly") + " "}{t("reportLevelRule", { videos: level.videos })}</p>
        </>
      )}
    </div>
  );
}
