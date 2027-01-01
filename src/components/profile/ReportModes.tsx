import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDispatch } from "react-redux";
import {
  ChatBubbleLeftEllipsisIcon, CheckCircleIcon, ChevronDownIcon, DocumentTextIcon,
  RectangleGroupIcon, ScaleIcon, SpeakerWaveIcon,
} from "@heroicons/react/24/outline";
import { api } from "@/api/api";
import type {
  Evidence, JointStats, PointCounts, ReportMode, ReportRecommendation, SemanticStats, StageContent, StageMeta,
} from "@/utils/listeningTypes";
import {
  comparablePairs, percent, pointBreakdown, reportDate, reportMode, skillKey, statuses,
} from "@/utils/reportMetrics";
import AiNotice from "@/components/AiNotice";
import VideoCard from "@/components/dictation/video/VideoCard";
import { VideoCardGrid } from "@/components/dictation/video/Widget";
import { setChannelName, setVideoName } from "@/redux/navigationSlice";

const panel = "min-w-0 rounded-2xl border border-slate-200/80 bg-white/80 p-4 lg:p-5 dark:border-white/10 dark:bg-white/[.04]";
const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";
const action = "inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-200 disabled:opacity-50";
const modes = { words: DocumentTextIcon, semantic: ChatBubbleLeftEllipsisIcon, combined: RectangleGroupIcon };

export function ModeSelector({ content, selected, change }: {
  content: StageContent;
  selected: ReportMode;
  change: (mode: ReportMode) => void;
}) {
  const { t } = useTranslation();
  const { preferred, available } = reportMode(content);
  if (available.length < 2) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex max-w-full flex-wrap gap-1 rounded-2xl border border-slate-200/60 bg-slate-100 p-1 dark:border-white/10 dark:bg-black/30">
        {available.map((mode) => {
          const Icon = modes[mode];
          return (
            <button key={mode} type="button" aria-pressed={selected === mode} onClick={() => change(mode)}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white/40 aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm dark:text-slate-300 dark:hover:bg-white/10 dark:aria-pressed:bg-indigo-500/30 dark:aria-pressed:text-indigo-100">
              <Icon className="h-4 w-4" aria-hidden />{t("reportMode_" + mode)}
              {preferred === mode && <span className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200">
                {t("reportAuto")}
              </span>}
            </button>
          );
        })}
      </div>
      <div className={`min-w-[14rem] flex-1 ${muted}`}>
        <p>{t("reportScope", { videos: content.videos })}</p>
        <div className="flex flex-wrap items-start gap-x-3">
          <span>{t("reportShared")}</span>
          <details>
            <summary className="cursor-pointer font-medium text-indigo-700 dark:text-indigo-300">{t("reportHowChosen")}</summary>
            <p className="mt-1">{t("reportViewRule")}</p>
          </details>
        </div>
      </div>
    </section>
  );
}

export function Sources({ content }: { content: StageContent }) {
  const { t } = useTranslation();
  const source = content.sourceCounts;
  // Worth a line only where earlier saved answers are mixed in
  if (!source || !(source.savedWords + source.savedSemantic)) return null;
  return (
    <div className={`mt-3 border-t border-indigo-500/10 pt-3 ${muted}`}>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {content.sampleCount != null && <strong>{t("reportUnique", { count: content.sampleCount })}</strong>}
        {source.firstWords + source.savedWords > 0 && <span>{t("reportMode_words")} · {t("reportSources", { first: source.firstWords, saved: source.savedWords })}</span>}
        {source.firstSemantic + source.savedSemantic > 0 && <span>{t("reportMode_semantic")} · {t("reportSources", { first: source.firstSemantic, saved: source.savedSemantic })}</span>}
      </div>
      <p className="mt-1">{t("reportSavedHint")}</p>
    </div>
  );
}

const tones = { covered: "bg-teal-500", partial: "bg-indigo-500", missed: "bg-amber-400", wrong: "bg-rose-500" };

function PointBar({ counts }: { counts: PointCounts }) {
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
      {pointBreakdown(counts).map(({ key, share }) => (
        <span key={key} className={tones[key]} style={{ width: (share ?? 0) + "%" }} />
      ))}
    </div>
  );
}

export function MeaningPanel({ semantic }: { semantic: SemanticStats }) {
  const { t } = useTranslation();
  const total = statuses.reduce((n, key) => n + semantic.points[key], 0);
  const categories = semantic.categories.filter((item) => item.total);
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ChatBubbleLeftEllipsisIcon className="h-5 w-5 text-teal-700 dark:text-teal-300" />{t("reportPoints")}
        </h2>
        <span className={muted}>{t("reportPointCount", { count: total })}</span>
      </div>
      <div className="mt-3 grid items-center gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <dl className="space-y-2.5">
          {(["main_idea", "details", "accuracy"] as const).map((key) => (
            <div key={key} className="flex items-center gap-3 text-sm">
              <dt className="min-w-[6rem]">{t("semanticDimension_" + key)}</dt>
              <dd className="flex flex-1 items-center gap-2">
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10" aria-hidden>
                  {semantic.dimensions[key] != null && (
                    <span className="block h-full rounded-full bg-teal-500" style={{ width: percent(semantic.dimensions[key]) }} />
                  )}
                </span>
                <span className="w-11 text-right font-semibold tabular-nums">{percent(semantic.dimensions[key])}</span>
              </dd>
            </div>
          ))}
        </dl>
        {total ? (
          <div>
            <PointBar counts={semantic.points} />
            <dl className="mt-3 grid grid-cols-4 gap-2">
              {statuses.map((key) => (
                <div key={key}>
                  <dt className={`flex items-center gap-1.5 ${muted}`}>
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${tones[key]}`} />{t("reportStatus_" + key)}
                  </dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums">{semantic.points[key]}</dd>
                </div>
              ))}
            </dl>
            <p className={muted}>{t("reportPointRule")}</p>
          </div>
        ) : <p className={muted}>{t("reportNoPoints")}</p>}
      </div>
      {!!categories.length && (
        <details className="group mt-3 border-t border-slate-200 pt-2.5 dark:border-white/10">
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-indigo-700 dark:text-indigo-300">
            <ChevronDownIcon className="h-4 w-4 group-open:rotate-180" />{t("reportBreakdown")}
          </summary>
          <div className="mt-2 overflow-auto">
            <table className="w-full min-w-[430px] text-right text-xs tabular-nums">
              <thead className={muted}><tr>
                <th scope="col" className="text-left">{t("reportCategory")}</th>
                {statuses.map((key) => <th scope="col" key={key}>{t("reportStatus_" + key)}</th>)}
                <th scope="col">{t("reportVideoCount")}</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                {categories.map((row) => (
                  <tr key={row.key}>
                    <th scope="row" className="w-1/3 py-2 pr-2 text-left font-medium">
                      <span className="mb-1 block">{t(skillKey(row.key, "semantic"))} · {row.total}</span>
                      <PointBar counts={row} />
                    </th>
                    {statuses.map((key) => <td key={key}>{row[key]}</td>)}
                    <td>{row.videos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export function PairedPanel({ joint, open, busy }: {
  joint?: JointStats;
  open: (evidence: Evidence) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const comparable = joint && comparablePairs(joint);
  return (
    <section className={panel}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ScaleIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-300" />{t("reportBlindPairs")}
        </h2>
        {comparable && <span className={muted}>{t("reportPairedCount", { count: joint.count })}</span>}
      </header>
      {comparable ? (
        <>
          <div className="my-3 grid items-center gap-3 lg:grid-cols-[.65fr_1.35fr]">
            <dl className="grid grid-cols-2 gap-3">
              {[["words", joint.wordScore], ["semantic", joint.semanticScore]].map(([key, value]) => (
                <div key={key} className="rounded-xl bg-indigo-500/10 px-3 py-2">
                  <dt className={muted}>{t("reportMode_" + key)}</dt>
                  <dd className="text-xl font-semibold text-indigo-800 dark:text-indigo-200">{value}%</dd>
                </div>
              ))}
            </dl>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {(["strongBoth", "wordsAhead", "meaningAhead", "needsBoth"] as const).map((key) => (
                <div key={key} className="flex items-center justify-between gap-1 rounded-lg bg-slate-500/5 px-3 py-2">
                  <dt>{t("reportPair_" + key)}</dt><dd className="font-semibold tabular-nums">{joint[key]}</dd>
                </div>
              ))}
            </dl>
          </div>
          <p className={muted}>{t("reportPairedRule")}</p>
          {!!joint.evidence.length && <div className="mt-2 flex flex-wrap gap-2">
            {joint.evidence.map((evidence, i) => (
              <button type="button" key={i} className={action} onClick={() => open(evidence)} disabled={busy}>
                <SpeakerWaveIcon className="h-4 w-4" />{t("reportExample", { number: i + 1 })}
                {evidence.wordScore != null && evidence.semanticScore != null &&
                  <span>· {evidence.wordScore}% / {evidence.semanticScore}%</span>}
              </button>
            ))}
          </div>}
        </>
      ) : <p className={`mt-2 ${muted}`}>{t("reportNoPairs", { count: joint?.count ?? 0 })}</p>}
    </section>
  );
}

export function Preliminary({ content }: { content: StageContent }) {
  const { t } = useTranslation();
  const focus = content.focus[0];
  return (
    <>
      <section className="space-y-3 rounded-2xl border border-teal-600/20 bg-gradient-to-br from-teal-500/10 to-transparent p-5">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-teal-800 dark:text-teal-300">
          <CheckCircleIcon className="h-5 w-5" />{t("reportPreliminary")}
          <span className="rounded-lg bg-teal-500/10 px-2 py-1 text-xs">{t("reportNoTrialUse")}</span>
        </h2>
        <p className={muted}>{t("reportPreliminaryRule")}</p>
        <p className="text-base font-medium">{content.summary}</p>
        <Sources content={content} />
        <AiNotice />
        {focus && <div className="rounded-xl bg-white/70 p-3 dark:bg-white/5">
          <h3 className="font-semibold">{t(skillKey(focus.key, "semantic"))}</h3>
          <p className={muted}>{t("reportErrorRate", { errors: focus.errors, total: focus.total, videos: focus.videos })}</p>
          {focus.note && <p className="mt-1 text-sm">{focus.note}</p>}
        </div>}
        {content.tips[0] && <p className="text-sm leading-relaxed">{content.tips[0]}</p>}
      </section>
      {content.semantic && <MeaningPanel semantic={content.semantic} />}
    </>
  );
}

export function StageTimeline({ history, active, onSelect }: {
  history: StageMeta[];
  active: number;
  onSelect: (id: number) => void;
}) {
  const { t, i18n } = useTranslation();
  if (history.length < 2) return null;
  return (
    <details className="group rounded-xl border border-slate-200/80 bg-white/70 px-4 py-2.5 dark:border-white/10 dark:bg-white/[.04]">
      <summary className="flex cursor-pointer items-center gap-3 text-sm font-medium">
        <span>{t("reportTimeline", { count: history.length })}</span>
        <span className={`${muted} ml-auto truncate`}>
          {history.slice(0, 4).reverse().map((item) => t("reportStage", { count: item.milestone })).join(" → ")}
        </span>
        <ChevronDownIcon className="h-4 w-4 group-open:rotate-180" />
      </summary>
      <p className={`my-2 ${muted}`}>{t("reportTimelineRule")}</p>
      <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {history.map((meta) => (
          <button key={meta.id} type="button" onClick={() => onSelect(meta.id)} aria-pressed={active === meta.id}
            className="rounded-xl border border-slate-500/15 p-3 text-left text-xs hover:border-indigo-400 aria-pressed:border-indigo-500 aria-pressed:bg-indigo-500/10">
            <div className="mb-2 flex flex-wrap justify-between gap-1">
              <strong>{t("reportStage", { count: meta.milestone })}</strong>{reportDate(meta.createdAt, i18n.language)}
            </div>
            {(["wordScore", "semanticScore"] as const).map((field) => (
              <div key={field} className="mt-1 flex items-center gap-2">
                <span className="min-w-16">{t(field === "wordScore" ? "reportMode_words" : "reportMode_semantic")}</span>
                <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-500/15">
                  {meta[field] != null && <span style={{ width: percent(meta[field]) }}
                    className={`block h-full rounded-full ${field === "wordScore" ? "bg-indigo-500" : "bg-teal-500"}`} />}
                </span>
                <span className="w-10 text-right tabular-nums">{percent(meta[field])}</span>
              </div>
            ))}
          </button>
        ))}
      </div>
    </details>
  );
}

// Fetch only when the section approaches the viewport. Opening the report or switching
// views must not start practice or consume a video allowance.
export function Recommendations({ id, mode }: { id: number; mode: ReportMode }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [pictures, setPictures] = useState<Record<string, boolean>>({});
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [items, setItems] = useState<Partial<Record<ReportMode, ReportRecommendation[]>>>({});
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!section.current || !("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);
  const videos = items[mode];
  useEffect(() => {
    if (!visible || videos) return;
    let current = true;
    setFailed(false);
    api.getReportRecommendations(id, mode).then(({ data }) => {
      if (current) setItems((prev) => ({ ...prev, [mode]: data.items }));
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [id, mode, visible, retry, videos]);
  return (
    <section ref={section} className={panel}>
      <h2 className="mb-2 text-base font-semibold">{t("recommendTitle")}</h2>
      {videos?.length ? <VideoCardGrid>
        {videos.map((item) => {
          const title = item.title || item.videoId;
          return (
            <VideoCard key={`${item.channelId}-${item.videoId}`} videoId={item.videoId} videoTitle={title} progress={0}
              linkPath={`/dictation/video/${encodeURIComponent(item.channelId)}/${encodeURIComponent(item.videoId)}`}
              onVideoClick={() => {
                dispatch(setChannelName(item.channelName ?? ""));
                dispatch(setVideoName(title));
              }}
              isImageLoaded={pictures[item.videoId] ?? null}
              onImageLoad={(key) => setPictures((prev) => ({ ...prev, [key]: true }))}
              onImageFail={(key) => setPictures((prev) => ({ ...prev, [key]: false }))}
              difficultyLevel={item.level} channelName={item.channelName} channelImageUrl={item.channelImage}
              note={[
                item.mode && t("reportMode_" + item.mode),
                item.skill && t(skillKey(item.skill, item.mode === "semantic" ? "semantic" : "words")),
              ].filter(Boolean).join(" · ")} />
          );
        })}
      </VideoCardGrid> : !videos && failed
        ? <button className={action} type="button" onClick={() => setRetry(retry + 1)}>{t("aiSummaryRetry")}</button>
        : <p className={muted}>{t(videos ? "recommendNone" : "loading")}</p>}
    </section>
  );
}
