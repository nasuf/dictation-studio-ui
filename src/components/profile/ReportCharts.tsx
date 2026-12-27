import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { Ability, ReportMode, Trend } from "@/utils/listeningTypes";
import { abilityGroups, nearestObservation, percent, reportDate, skillKey, trendWindow } from "@/utils/reportMetrics";

const panel = "min-w-0 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[.04]";
const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";
const tabs = "inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-black/30";
const tab = "rounded-lg px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm dark:aria-pressed:bg-slate-700 dark:aria-pressed:text-indigo-200";

function Radar({ axes, active }: { axes: Ability[]; active: string }) {
  const point = (i: number, scale: number) => {
    const angle = i * 2 * Math.PI / axes.length;
    return { x: 110 + Math.sin(angle) * scale, y: 110 - Math.cos(angle) * scale };
  };
  const vertices = (field: "score" | "previous") => axes.flatMap((axis, i) => {
    const value = axis[field];
    return value == null ? [] : [{ ...point(i, value * 0.82), key: axis.key }];
  });
  const shape = (points: { x: number; y: number }[]) => points.map(({ x, y }) => `${x},${y}`).join(" ");
  const current = vertices("score");
  const previous = vertices("previous");
  // Fill only complete polygons. For sparse axes draw the available segments, leaving gaps.
  const outline = (field: "score" | "previous") => axes.map((axis, i) => {
    const j = (i + 1) % axes.length;
    const start = axis[field];
    const end = axes[j][field];
    if (start == null || end == null) return "";
    const a = point(i, start * 0.82), b = point(j, end * 0.82);
    return `M${a.x},${a.y} L${b.x},${b.y}`;
  }).join(" ");
  // Unknown dimensions have no vertex. Never shrink a missing score to the chart centre.
  return (
    <svg viewBox="0 0 220 220" aria-hidden className="w-full max-w-[244px] text-slate-300 dark:text-slate-600">
      {[1, .75, .5, .25].map((scale) => (
        <polygon key={scale} points={shape(axes.map((_, i) => point(i, scale * 82)))}
          stroke="currentColor" fill="currentColor" fillOpacity=".05" />
      ))}
      {axes.map((axis, i) => {
        const edge = point(i, 82);
        const label = point(i, 99);
        return (
          <g key={axis.key}>
            <line x1={110} y1={110} x2={edge.x} y2={edge.y} stroke="currentColor" />
            <circle cx={label.x} cy={label.y} r="10" fill="currentColor"
              className={active === axis.key ? "text-indigo-600" : "text-slate-100 dark:text-slate-700"} />
            <text {...label} textAnchor="middle" dy=".34em" fontSize="12" fill="currentColor" fontWeight="600"
              className={active === axis.key ? "text-white" : "text-slate-600 dark:text-slate-200"}>{i + 1}</text>
          </g>
        );
      })}
      {previous.length >= 3 && (
        <path d={outline("previous")} fill="none" stroke="currentColor" strokeWidth={1.6} strokeDasharray="3 4"
          className="text-teal-600 dark:text-teal-400" />
      )}
      {current.length === axes.length && (
        <polygon points={shape(current)} fill="currentColor" fillOpacity=".16" className="text-indigo-600 dark:text-indigo-400" />
      )}
      <path d={outline("score")} fill="none" stroke="currentColor" strokeWidth={2}
        className="text-indigo-600 dark:text-indigo-400" />
      {current.map(({ x, y, key }) => (
        <circle key={key} cx={x} cy={y} r={active === key ? 5 : 3} fill="currentColor" stroke="white" strokeWidth={1}
          className="text-indigo-600 dark:text-indigo-400" />
      ))}
    </svg>
  );
}

export function AbilityChart({ abilities, measured }: { abilities: Ability[]; measured?: boolean }) {
  const { t } = useTranslation();
  const groups = abilityGroups(abilities);
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("");
  const group = groups.find((g) => g.key === category) ??
    [...groups].sort((a, b) => b.axes.filter((x) => x.score != null).length - a.axes.filter((x) => x.score != null).length)[0];
  if (!group) return <section className={panel}>{t("reportSample")}</section>;
  const axis = group.axes.find((x) => x.key === active) ??
    [...group.axes].sort((a, b) => (a.score ?? 101) - (b.score ?? 101))[0];
  const label = (key: string) => t(skillKey(key, group.key.startsWith("semantic") ? "semantic" : "words"));
  const previous = group.axes.filter((item) => item.previous != null).length >= 3;
  return (
    <section className={panel}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t("reportRadar")}</h2>
        <div className={tabs}>
          {groups.map(({ key }) => (
            <button key={key} type="button" className={tab} aria-pressed={key === group.key}
              onClick={() => { setCategory(key); setActive(""); }}>{t("reportGroup_" + key)}</button>
          ))}
        </div>
      </header>
      <div className="my-3 grid items-center gap-2 grid-cols-[minmax(110px,1fr)_minmax(145px,1fr)]">
        <div className="grid justify-items-center">
          <Radar axes={group.axes} active={axis.key} />
          {previous && (
            <span className={`flex items-center gap-1 ${muted}`}>
              <span className="w-5 border-t-2 border-dashed border-teal-600 dark:border-teal-400" />{t("reportPrevious")}
            </span>
          )}
        </div>
        <div>
          {group.axes.map((item, i) => (
            <button key={item.key} type="button" aria-pressed={item.key === axis.key} onClick={() => setActive(item.key)}
              className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-left text-xs hover:bg-indigo-500/10 aria-pressed:bg-indigo-500/10">
              <span className="text-indigo-700 dark:text-indigo-300">{i + 1}</span>
              <span className="flex-1 break-words">{label(item.key)}</span>
              <span className="font-semibold tabular-nums">{percent(item.score)}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="rounded-xl bg-slate-100/80 p-2.5 text-xs leading-relaxed dark:bg-black/20" aria-live="polite">
        <strong>{label(axis.key)} · {percent(axis.score)}</strong>
        {axis.previous != null && <> · {t("reportPrevious")} {percent(axis.previous)}</>}
        <br />{axis.sentences != null ? t("reportWordAxis", {
          total: axis.total, errors: axis.errors, videos: axis.videos, sentences: axis.sentences,
        }) : t(group.key === "semantic" ? "reportSemanticSample" : group.key === "semanticDetails" ? "reportSemanticAxis" : measured ? "reportMeasuredAxis" : "reportAxisSample", {
          total: axis.total, errors: axis.errors, videos: axis.videos,
        })}
        {axis.low != null && axis.high != null && <> {t("reportRange", { low: axis.low, high: axis.high })}</>}
      </p>
      <p className={`${muted} mt-2`}>{t(axis.sentences != null ? "reportWordSample" : "reportSample")}</p>
    </section>
  );
}

const allSeries = [
  { key: "accuracy", label: "reportFirst", color: "text-indigo-600 dark:text-indigo-400" },
  { key: "review", label: "reportReview", color: "text-teal-700 dark:text-teal-400" },
  { key: "semantic", label: "reportRetelling", color: "text-amber-700 dark:text-amber-400" },
  { key: "semanticReview", label: "reportMeaningReview", color: "text-rose-700 dark:text-rose-300" },
] as const;

function DailyPlot({ points, days, until, mode }: { points: Trend[]; days: number; until: string; mode?: ReportMode }) {
  const { t, i18n } = useTranslation();
  const [cursor, setCursor] = useState<number>();
  const { rows, dateAt } = trendWindow(points, days, until, mode);
  const series = allSeries.filter(({ key }) => {
    if (key === "semanticReview" && !rows.some((row) => row.semanticReview != null)) return false;
    return key === "semantic" || key === "semanticReview" ? mode !== "words" : mode !== "semantic";
  });
  const selected = cursor == null ? rows.at(-1) : nearestObservation(rows, cursor);
  if (!selected) return <p className={`${muted} my-auto py-16 text-center`}>{t("reportNoTrend")}</p>;
  const x = (offset: number) => 340 * offset / (days - 1) + 5;
  const y = (value: number) => 126 - value * 1.2;
  const date = (offset: number) => reportDate(dateAt(offset), i18n.language, true);
  return (
    <div className="my-auto">
      <div className="mt-4 flex gap-1.5">
        <div aria-hidden className="flex flex-col justify-between text-right text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          <span>100</span><span>50</span><span>0</span>
        </div>
        <div className="relative min-w-0 flex-1">
          <svg viewBox="0 0 350 132" preserveAspectRatio="none" aria-hidden className="h-36 w-full">
            {[0, 25, 50, 75, 100].map((value) => (
              <line key={value} x1="5" x2="345" y1={y(value)} y2={y(value)} stroke="currentColor" strokeDasharray="3 3"
                className="text-slate-300 dark:text-slate-600" />
            ))}
            <line x1={x(selected.offset)} x2={x(selected.offset)} y1="6" y2="126" stroke="currentColor"
              className="text-slate-400 dark:text-slate-500" />
            {series.map(({ key, color }) => {
              const values = rows.flatMap((row) => row[key] == null ? [] : [{
                x: x(row.offset), y: y(row[key]), active: row.offset === selected.offset,
              }]);
              return (
                <g key={key} className={color}>
                  <polyline points={values.map((v) => `${v.x},${v.y}`).join(" ")} stroke="currentColor"
                    fill="none" strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {values.map((v) => (
                    <circle key={v.x} cx={v.x} cy={v.y} fill="currentColor" r={v.active ? 4 : values.length > 35 ? 1.4 : 2.5}
                      stroke={v.active ? "white" : "none"} />
                  ))}
                </g>
              );
            })}
          </svg>
          <input type="range" aria-label={t("reportSelectDay")} min={0} max={days - 1} value={cursor ?? selected.offset}
            className="absolute inset-0 h-full w-full cursor-crosshair opacity-0 focus-visible:opacity-20"
            aria-valuetext={date(selected.offset)} onChange={(e) => setCursor(+e.target.value)}
            onPointerMove={(event) => {
              if (event.pointerType !== "mouse") return;
              const rect = event.currentTarget.getBoundingClientRect();
              setCursor(Math.max(0, Math.min(days - 1, Math.round((event.clientX - rect.left) * (days - 1) / rect.width))));
            }} />
        </div>
      </div>
      <div className={`${muted} ml-6 mt-1 flex justify-between`}>
        {[0, Math.floor((days - 1) / 2), days - 1].map((i) => <span key={i}>{date(i)}</span>)}
      </div>
      <div className="mt-3 rounded-xl bg-slate-100/80 px-3 py-2 dark:bg-black/20" aria-live="polite">
        <p className={muted}>{date(selected.offset)}
          {mode !== "semantic" && " · " + t("reportDaily", { count: selected.sentences })}
          {mode !== "words" && selected.semanticCount != null && " · " + t("reportDailyMeaning", { count: selected.semanticCount })}
        </p>
        <dl className={`mt-1 grid gap-2 ${series.length === 3 ? "grid-cols-3" : series.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
          {series.map(({ key, color, label }) => (
            <div key={key}>
              <dt className={`flex items-center gap-1 text-xs ${color}`}>
                <span className="h-2 w-2 shrink-0 rounded-full bg-current" />{t(label)}
              </dt>
              <dd className="text-base font-semibold tabular-nums">{percent(selected[key])}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function TrendChart({ language, snapshot, mode }: { language: string; snapshot?: Trend[]; mode?: ReportMode }) {
  const { t, i18n } = useTranslation();
  const [days, setDays] = useState(30);
  const [level, setLevel] = useState<number>();
  const [live, setLive] = useState<Trend[] | null>(null);
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (snapshot) return;
    let current = true;
    setFailure(false);
    setLive(null);
    api.getListeningTrend(language, days, level)
      .then(({ data }) => { if (current) setLive(data.points); })
      .catch(() => { if (current) setFailure(true); });
    return () => { current = false; };
  }, [snapshot, days, language, level, retry]);

  const until = snapshot?.map((row) => row.date).sort().at(-1) ?? new Date().toISOString().slice(0, 10);
  const points = snapshot ?? live;
  return (
    <section className={`${panel} flex flex-col`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t("reportTrend")}</h2>
        <div className={tabs}>
          {[7, 30, 90].map((n) => (
            <button key={n} type="button" className={tab} aria-pressed={n === days}
              onClick={() => setDays(n)}>{t("packDays", { days: n })}</button>
          ))}
        </div>
      </header>
      <div className={`${muted} mt-2 flex flex-wrap items-center justify-between gap-1`}>
        <p>{snapshot ? t("reportSnapshot", { date: reportDate(until, i18n.language) }) : t("reportLive")}</p>
        {!snapshot && <select aria-label={t("difficulty")} value={level ?? ""} onChange={(e) => setLevel(+e.target.value || undefined)}
          className="rounded-lg border border-slate-200 bg-transparent p-1 dark:border-white/20 dark:bg-neutral-800">
          <option value="">{t("packLevels")}</option>
          {[1,2,3,4,5].map((n) => <option key={n} value={n}>{t("difficultyLevel", { level: n })}</option>)}
        </select>}
      </div>
      {failure ? (
        <p role="alert" className={`${muted} my-auto py-8 text-center`}>{t("packProfileFailed")}{" "}
          <button type="button" className="underline" onClick={() => setRetry((value) => value + 1)}>{t("aiSummaryRetry")}</button>
        </p>
      ) : !points ? <p role="status" className={`${muted} my-auto p-6 text-center`}>{t("loading")}</p> :
        <DailyPlot key={`${language}-${days}-${level}-${mode}`} mode={mode} points={points} days={days} until={until} />}
      <p className={`${muted} mt-2`}>{mode && t("reportOnlyVerified")} {t("reportTrendNote")}</p>
    </section>
  );
}
