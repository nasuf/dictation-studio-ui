import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Modal, Spin } from "antd";
import {
  ArrowRightIcon, ArrowPathIcon, BookOpenIcon, CalendarDaysIcon, ChartBarIcon, CheckIcon,
  ChevronDownIcon, MusicalNoteIcon, PlayIcon, SparklesIcon, SpeakerWaveIcon,
} from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import ClipPlayer from "@/components/dictation/video/ClipPlayer";
import { CoachHistory, CoachPractice } from "@/components/dictation/video/CoachPractice";
import type { Clip } from "@/utils/coach";
import type { Evidence, ListeningOverview, ReportMode, StageMeta, StageReport } from "@/utils/listeningTypes";
import { completedPlan, evidenceExcerpt, percent, reportDate, reportLanguages, reportMode, reportProgress, skillKey } from "@/utils/reportMetrics";
import { REPORTS_CHANGED, REPORT_QUEUED } from "@/utils/reportBadge";
import { AbilityChart, TrendChart } from "./ReportCharts";
import { MeaningPanel, ModeSelector, PairedPanel, Preliminary, Recommendations, Sources, StageTimeline } from "./ReportModes";
import { tipKey } from "@/utils/weakPoints";
import { causeKey } from "@/utils/differenceCauses";
import DiagnosisPanel from "./DiagnosisPanel";
import LevelCard from "./LevelCard";
import WrongPairs from "./WrongPairs";
import ReportGuide, { EvidenceLadder } from "./ReportGuide";
import AiNotice from "@/components/AiNotice";

const panel = "min-w-0 rounded-2xl border border-slate-200/80 bg-white/80 p-4 lg:p-5 dark:border-white/10 dark:bg-white/[.04]";
const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";
const accent = "text-indigo-700 dark:text-indigo-300";
const chip = "inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-200 disabled:opacity-50";
const select = "max-w-full truncate rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-sm font-medium dark:border-white/10 dark:bg-neutral-800";
const icon = "h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300";
const languages: Record<string, string> = {
  en: "english", ja: "japanese", ko: "korean", zh: "chinese", de: "german", es: "spanish", fr: "french",
};

function Failure({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  return <p role="alert" className={`${panel} text-sm`}>{t("packProfileFailed")}{" "}
    <button type="button" className={chip} onClick={retry}>{t("aiSummaryRetry")}</button>
  </p>;
}

function Progress({ overview, language, refresh }: { overview: ListeningOverview; language: string; refresh: () => void }) {
  const { t } = useTranslation();
  const { filled, total, videos, left, sentencesLeft, first } = reportProgress(overview, language);
  const row = overview.languages.find((l) => l.language === language);
  const locked = !overview.full && overview.trialUsed;
  const pending = overview.pending.includes(language);
  return (
    <section className={`${panel} grid gap-4 lg:grid-cols-2 lg:gap-8`}>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">{t(first ? "reportFirstTarget" : "reportNextTarget")}</h2>
          <span className={`text-sm font-semibold tabular-nums ${accent}`}>
            {first ? t("reportGoalRail", { done: filled, total }) : t("reportProgress", { done: filled, total, videos })}
          </span>
        </div>
        <div className="my-2.5 flex gap-1.5" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i < filled ? "bg-indigo-500" : "bg-slate-200 dark:bg-slate-700"}`} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {pending ? (
            <span role="status" className={`flex items-center gap-2 ${accent}`}><Spin size="small" />{t("reportPending")}</span>
          ) : locked ? <Link to="/profile/upgrade-plan" className={`font-medium hover:underline ${accent}`}>{t("reportUpgrade")} →</Link> : (
            <Link to="/dictation/video" className={`inline-flex items-center gap-1 font-medium hover:underline ${accent}`}>
              {left > 0 ? t("reportLeft", { count: left }) : sentencesLeft > 0
                ? t("reportNeedSentences", { count: sentencesLeft }) : t("videoDictation")}
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          )}
          {pending && <button type="button" onClick={refresh} aria-label={t("reportRefresh")} className={chip}>
            <ArrowPathIcon className="h-3.5 w-3.5" />
          </button>}
        </div>
        {row && <EvidenceLadder complete={row.complete ?? row.sentences} stages={overview.stages} />}
        {first && !row?.preliminary && !pending && (
          <p className={`${muted} mt-1.5`}>
            {t("reportQuickProgress", { videos: row?.semanticVideos ?? 0, count: row?.semanticEligible ?? 0 })}
          </p>
        )}
        <div className={`mt-2 ${muted}`}>
        <p>{t("reportRule", { interval: overview.interval, min: overview.minSentences, per: overview.minPerVideo })}</p>
        {!overview.full && <p className={`mt-1 font-medium ${accent}`}>{t(locked ? "reportTrialUsed" : "reportTrial")}</p>}
        {row && (
          <p className="mt-1.5 flex flex-wrap gap-x-3 tabular-nums">
            {row.words != null && row.semantic != null ? (row.semantic > 0 || !!row.saved) && (
              <span>{t("reportAllSamples", { words: row.words, semantic: row.semantic, saved: row.saved ?? 0 })}</span>
            ) : (
              <span>{t("reportAllFirst", { count: row.practiceSentences ?? row.sentences, score: percent(row.accuracy) })}</span>
            )}
            {row.minutes != null && <span>{t("reportTime", { minutes: row.minutes })}</span>}
          </p>
        )}
        </div>
      </div>
      <LevelCard level={row?.level} />
    </section>
  );
}

function RetryReport({ language, availableAt, reload }: { language: string; availableAt: number; reload: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  const [until, setUntil] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const seconds = Math.max(0, Math.ceil((Math.max(until, availableAt) - clock) / 1000));
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setClock(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, clock]);
  const retry = async () => {
    if (busy || seconds) return;
    setBusy(true);
    setFailure(false);
    try {
      await api.retryListeningReport(language);
      reload();
    } catch {
      setFailure(true);
    } finally {
      setBusy(false);
      setClock(Date.now());
      setUntil(Date.now() + 60_000);
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-4 py-3 text-sm" role="status">
      <span>{t(failure ? "reportRetryFailure" : "reportRetryHint")}</span>
      <button type="button" disabled={busy || seconds > 0} className={chip} onClick={retry}>
        {busy ? <Spin size="small" /> : t("aiSummaryRetry")}{seconds > 0 && ` · ${seconds}s`}
      </button>
    </div>
  );
}

function Summary({ report, mode }: { report: StageReport; mode?: ReportMode }) {
  const { t, i18n } = useTranslation();
  const c = report.content;
  const { preferred, view } = reportMode(c, mode);
  const alternate = mode !== preferred && !!view;
  const commentary = alternate ? view : c;
  const semantic = c.semantic;
  const first = c.sourceCounts;
  const comparison = mode === "semantic" ? semantic?.comparison : c.comparison;
  const shown = (mode !== "semantic" && c.change) || comparison;
  const locale = report.explanationLanguage === "zhTraditional" ? "zh-Hant" : report.explanationLanguage;
  const ai = c.ai && !alternate;
  const measures: [string, string | number][] = mode === "semantic" ? [
    ["reportMeaningScore", percent(semantic?.score)], ["reportMeaningReview", percent(semantic?.reviewScore)],
    ["reportFixed", semantic?.repeated ? `${semantic.recovered}/${semantic.repeated}` : "–"],
  ] : mode === "combined" ? [
    ["reportWordScore", percent(c.accuracy)], ["reportMeaningScore", percent(semantic?.score)],
    ["reportSampleCount", c.sampleCount ?? "–"],
  ] : [
    [first ? "reportWordScore" : "reportFirst", percent(c.accuracy)], ["reportReview", percent(c.reviewAccuracy)],
    c.complete != null ? ["reportComplete", `${c.complete}/${c.sentences}`]
      : ["reportFixed", c.repeated ? `${c.recovered}/${c.repeated}` : "–"],
  ];
  // The measured summary says it already
  const status = mode !== "semantic" && c.stage && (c.stage === "early" || (c.stage === "collecting" && ai)) ? c.stage : undefined;
  return (
    <section className="relative overflow-hidden rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5 dark:border-indigo-500/25 dark:from-indigo-950/80 dark:via-neutral-900 dark:to-violet-950/40">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={`flex items-center gap-2 font-semibold ${accent}`}>
          {ai ? <SparklesIcon className={icon} /> : <ChartBarIcon className={icon} />}
          {t(ai ? "reportCoach" : "reportBasic")}
          {report.trial && <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs">{t("reportSampleCopy")}</span>}
        </h2>
        <p className={muted}>{t("reportAsOfSamples", {
          date: reportDate(report.createdAt, i18n.language), videos: c.videos,
          sentences: c.sentences, semantic: c.semanticCount,
        })}</p>
      </header>
      <div className="mt-4 grid items-center gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(340px,1fr)]">
        <div lang={locale} className="space-y-2 break-words">
          <p className="text-base font-medium leading-relaxed">{commentary.summary}</p>
          {commentary.strengths.map((s, i) => <p key={i} className="flex gap-2 text-sm leading-relaxed">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />{s}
          </p>)}
        </div>
        <dl className="grid grid-cols-3 gap-2 divide-x divide-indigo-200/70 rounded-2xl bg-white/75 py-3.5 text-center dark:divide-white/15 dark:bg-white/5">
          {measures.map(([label, value]) => (
            <div key={label} className="min-w-0 px-1">
              <dt className={muted}>{t(label)}</dt>
              <dd className="mt-0.5 text-xl font-semibold tracking-tight tabular-nums lg:text-2xl">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Sources content={c} />
      {status && (
        <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          {t("reportStage_" + status, { needed: c.needed })}
        </p>
      )}
      {/* The meaning scores come from AI also when the text around them doesn't */}
      {(ai || (mode && mode !== "words")) && <AiNotice className="mt-2" />}
      {view && !view.adequate && (
        <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          {t(mode === "combined" ? "reportSparseCombined" : "reportSparse")}
        </p>
      )}
      <details className={`mt-3 ${muted}`}>
        <summary className={`cursor-pointer font-medium ${accent}`}>{t("reportHow")}</summary>
        <p className="mt-1">{c.complete != null && t("reportWeightRule") + " "}{t(first ? "reportSampleRules" : "reportMeasures")}</p>
        <p className="mt-1">{c.change && mode !== "semantic" ? t("reportChange", c.change) : comparison
          ? t(mode === "semantic" ? "reportCompareMeaning" : "reportCompare", comparison)
          : t("reportNoCompare")}{shown?.changed === false && " " + t("reportWithinNoise", { margin: shown.margin })}</p>
        {mode === "combined" && semantic?.comparison && <p className="mt-1">{t("reportCompareMeaning", semantic.comparison)}</p>}
        {alternate && c.ai && <p className="mt-2" lang={locale}><strong>{t("reportCoach")} · </strong>{c.summary}</p>}
      </details>
    </section>
  );
}

type Request = Parameters<typeof api.getReportClips>[1];
type OpenClips = (params: Request) => void;

function Examples({ evidence, open, busy }: { evidence: Evidence[]; open: OpenClips; busy: boolean }) {
  const { t } = useTranslation();
  return <>
    {evidence.map((item, i) => (
      <button key={i} type="button" className={chip} disabled={busy} onClick={() => open({ evidence: item })}>
        <SpeakerWaveIcon className="h-4 w-4" />
        {t("reportExample", { number: i + 1 })}
      </button>
    ))}
  </>;
}

function Activities({ report, mode, onSync, pin, onComplete, charts }: {
  charts: ReactNode;
  report: StageReport;
  mode?: ReportMode;
  onSync: () => void;
  pin: () => void;
  onComplete: (days: number[]) => void;
}) {
  const { t } = useTranslation();
  const { id, content } = report;
  const { view, preferred } = reportMode(content, mode);
  const plan = view?.plan ?? content.plan;
  const focus = view?.focus ?? content.focus;
  const tips = view && mode !== preferred ? view.tips : content.tips;
  const improved = (content.improved ?? []).filter((item) => !mode || mode === "combined" || item.mode === mode);
  const days = completedPlan(report, mode);
  const words = mode !== "semantic" && (!view || (view.adequate && !!content.views?.words?.adequate));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [player, setPlayer] = useState<{ clip: Clip; evidence: Evidence }>();
  const [practice, setPractice] = useState<{ clips: Clip[]; day?: number }>();
  const [unsaved, setUnsaved] = useState<number>();
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const outstanding = plan.find((item) => !days.includes(item.day));
  const excerpt = player && evidenceExcerpt(player.clip.transcript, player.evidence.cue);

  const open: OpenClips = async (params) => {
    if (lock.current) return;
    lock.current = true;
    // A pending report may finish while a learner is typing. Keep their exercise mounted.
    pin();
    setFailure("");
    setBusy(true);
    try {
      const { data } = await api.getReportClips(id, mode ? { ...params, view: mode } : params);
      if (!data.items.length) {
        setFailure("reportNoClips");
      } else if (params.evidence) {
        const { evidence } = params;
        const clip = data.items.find((c) => c.channelId === evidence.channelId && c.videoId === evidence.videoId &&
          c.index === evidence.index && c.transcriptVersion === evidence.transcriptVersion);
        if (clip) setPlayer({ clip, evidence });
        else setFailure("reportNoClips");
      } else {
        setPractice({ clips: data.items, day: params.day });
      }
    } catch {
      setFailure("coachFailed");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const complete = async (day: number) => {
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.completeReportDay(id, day, mode);
      onComplete(data.completedDays);
      setUnsaved(data.completedDays.includes(day) ? undefined : day);
    } catch {
      setUnsaved(day);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {busy && <div role="status" className="sticky top-1 z-10 flex justify-center"><Spin /></div>}
      {failure && <div role="alert" className="sticky top-1 z-10 flex items-center justify-between gap-3 rounded-xl bg-amber-100 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
        {t(failure)}
        <button type="button" aria-label={t("closeModal")} onClick={() => setFailure("")}>×</button>
      </div>}
      {mode === "combined" && <PairedPanel joint={content.joint} open={(evidence) => open({ evidence })} busy={busy} />}
      {mode !== "semantic" && content.diagnosis && <DiagnosisPanel diagnosis={content.diagnosis} language={report.language} busy={busy}
        examples={(evidence) => <Examples evidence={evidence} open={open} busy={busy} />}
        open={(evidence) => open({ evidence })} practise={(cause) => open({ cause, view: mode })} />}
      {(focus.length > 0 || !view || view.adequate) && <section className={panel}>
        <h2 className="flex items-center gap-2 text-base font-semibold"><ChartBarIcon className={icon} />{t("reportFocus")}</h2>
        {!focus.length ? <p className={`mt-2 ${muted}`}>{content.stage === "collecting" ? t("reportStage_collecting", { needed: content.needed })
          : t(content.stage && mode !== "semantic" ? "reportEven" : "reportNoFocus")}</p> : (
          <ol className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
            {focus.slice(0, 3).map((item, i) => (
              <li key={`${item.mode}-${item.key}`} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 last:pb-0">
                <span className={`self-start pt-0.5 text-lg font-medium tabular-nums ${accent}`}>0{i + 1}</span>
                <div className="min-w-[12rem] flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    {item.mode && <span className={`rounded-md bg-slate-500/10 px-1.5 py-0.5 ${muted}`}>{t("reportMode_" + item.mode)}</span>}
                    <h3 className="font-semibold">{t(skillKey(item.key, item.mode))}</h3>
                    {item.since && <span className={`rounded-md px-1.5 py-0.5 text-xs font-medium ${item.since === "new"
                      ? "bg-amber-500/10 text-amber-800 dark:text-amber-300" : "bg-slate-500/10 text-slate-700 dark:text-slate-300"}`}>
                      {t("reportSince_" + item.since)}
                    </span>}
                    <span className={muted}>{t(item.sentences != null ? "reportWordErrors" : "reportErrorRate", { total: item.total, errors: item.errors, videos: item.videos })}</span>
                  </div>
                  {!!item.pairs?.length && <WrongPairs pairs={item.pairs} open={(evidence) => open({ evidence })} busy={busy} />}
                  <p className="break-words text-sm leading-relaxed">{item.note ||
                    (item.mode === "semantic" ? t("reportMeaningTip", { skill: t(skillKey(item.key, item.mode)) }) : t(tipKey(item.key, report.language)))}</p>
                  {item.mode === "semantic" && item.evidence[0]?.point && (
                    <p className={`break-words ${muted}`}>
                      {item.evidence[0].status && <strong>{t("reportStatus_" + item.evidence[0].status)} · </strong>}
                      {item.evidence[0].point}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!item.pairs?.length && <Examples evidence={item.evidence} open={open} busy={busy} />}
                  <button type="button" className={chip} disabled={busy} onClick={() => open(mode ? { skill: item.key, mode: item.mode } : { skill: item.key })}>
                    <PlayIcon className="h-4 w-4" />{t("coachDrill")}
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
        {!!improved.length && <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 dark:border-white/10">
          {improved.map((item) => (
            <li key={`${item.mode}-${item.key}`} className="flex flex-wrap items-center gap-2 text-sm">
              <CheckIcon className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              {t("reportImproved", { skill: t(skillKey(item.key, item.mode)), previous: item.previous, current: item.current })}
            </li>
          ))}
        </ul>}
      </section>}
      {charts}

      <div className={`grid items-start gap-4 ${words && plan.length ? "lg:grid-cols-2" : ""}`}>
        {words && <section className={panel}>
          <h2 className="flex items-center gap-2 text-base font-semibold"><BookOpenIcon className={icon} />{t("reportWords")}</h2>
          <p className={`mt-1 ${muted}`}>{t("reportWordRule")}</p>
          {!content.words.length && <p className={`mt-4 ${muted}`}>{t("reportNoWords")}</p>}
          <div className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
            {content.words.slice(0, expanded ? content.words.length : 6).map((item) => (
              <details key={item.word} className="group">
                <summary className="flex cursor-pointer items-center gap-2 py-2.5 text-sm">
                  <ChevronDownIcon className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                  <span className="min-w-0 flex-1 break-words font-semibold">{item.word}</span>
                  <span className={muted}>{t("reportWordCount", { errors: item.errors, videos: item.videos })}</span>
                  <span className={`rounded-md px-1.5 py-1 text-xs font-medium ${item.status === "recovered"
                    ? "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                    : item.status === "improving" ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                    : "bg-amber-500/10 text-amber-800 dark:text-amber-300"}`}>{t("reportWord_" + item.status)}</span>
                </summary>
                <div className="mb-3 flex flex-wrap gap-1.5 pl-6">
                  <Examples evidence={item.evidence} open={open} busy={busy} />
                  <button type="button" disabled={busy} className={chip} onClick={() => open({ word: item.word })}>{t("reportWordDrill")}</button>
                </div>
              </details>
            ))}
          </div>
          {content.words.length > 6 && <button className={chip} type="button" onClick={() => setExpanded(!expanded)}>
            {t(expanded ? "reportLess" : "reportMore")}
          </button>}
        </section>}
        {plan.length > 0 && <section className={panel}>
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold"><CalendarDaysIcon className={icon} />{t("reportPlan")}</h2>
            <span className={`text-sm font-semibold tabular-nums ${accent}`}>{days.length} / {plan.length}</span>
          </header>
          <p className={`mt-1 ${muted}`}>{t("reportPlanRule")} {mode && t("reportPlanByMode")}</p>
          {unsaved != null && (
            <p role="alert" className="mt-2 text-sm text-amber-800 dark:text-amber-300">{t("reportIncomplete", { day: unsaved })}{" "}
              <button disabled={saving} type="button" className={chip} onClick={() => complete(unsaved)}>{t("aiSummaryRetry")}</button>
            </p>
          )}
          <ol className="mt-3 space-y-1">
            {plan.map((item) => {
              const done = days.includes(item.day);
              const next = item.day === outstanding?.day;
              return (
                <li key={item.day}>
                  <button type="button" disabled={busy || saving || (unsaved != null && item.day !== unsaved)}
                    onClick={() => open({ day: item.day })}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-indigo-500/10 disabled:opacity-60 ${next ? "bg-indigo-500/10" : ""}`}>
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done
                      ? "bg-teal-500/15 text-teal-700 dark:text-teal-300" : next ? "bg-indigo-600 text-white" : "bg-slate-500/10"}`}>
                      {done ? <CheckIcon aria-label={t("reportDone")} className="h-4 w-4" /> : item.day}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="sr-only">{t("reportDay", { day: item.day })} </span>
                      <span className="block font-medium">{item.cause ? t(causeKey(item.cause, report.language)) : item.skill ? t(skillKey(item.skill, item.mode)) : t("packMixed")}</span>
                      <span className={muted}>{item.mode && t("reportMode_" + item.mode) + " · "}{t("reportKind_" + item.kind)}</span>
                    </span>
                    <span className={muted}>~{item.minutes} {t("minutes")}</span>
                    <PlayIcon className={icon} />
                  </button>
                </li>
              );
            })}
          </ol>
        </section>}
      </div>
      {tips.length > 0 && (
        <section className={panel}>
          <h2 className="flex items-center gap-2 font-semibold"><MusicalNoteIcon className={icon} />{t("aiSummaryTips")}</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-indigo-500">
            {tips.map((tip, i) => <li key={i}>{tip}</li>)}
          </ul>
        </section>
      )}
      {player && (
        <Modal open centered footer={null} onCancel={() => setPlayer(undefined)}
          title={t("aiSentenceNumber", { number: player.clip.index + 1 })}
          styles={{ body: { maxHeight: "76vh", overflowY: "auto" } }}>
          <div className="space-y-3 break-words">
            <p className={muted}>{player.clip.title}</p>
            <ClipPlayer videoId={player.clip.videoId} item={player.clip} />
            <p className="text-base leading-relaxed">{excerpt?.before}
              {excerpt?.cue && <mark className="rounded bg-amber-200 px-1 text-neutral-900">{excerpt.cue}</mark>}{excerpt?.after}
            </p>
            {player.evidence.point && (
              <p className="rounded-lg bg-indigo-500/10 p-3 text-sm leading-relaxed">
                {player.evidence.status && <strong>{t("reportStatus_" + player.evidence.status)} · </strong>}
                {player.evidence.point}
              </p>
            )}
            {player.evidence.word && <p className="text-sm">
              {player.evidence.typed && <span>{t("summaryYouTyped")} · {player.evidence.typed} → </span>}
              <strong>{player.evidence.word}</strong>
            </p>}
            <button type="button" className={chip} onClick={() => {
              setPractice({ clips: [player.clip] });
              setPlayer(undefined);
            }}>{t((player.clip.mode ?? mode) === "semantic" ? "reportRetellAgain" : "sentencePractice")}</button>
          </div>
        </Modal>
      )}
      {practice && <CoachPractice plan={mode ? { ...practice, reportId: id, view: mode } : practice} onClose={() => { setPractice(undefined); onSync(); }}
        onComplete={practice.day != null ? () => complete(practice.day!) : undefined} />}
    </>
  );
}

function Stage({ meta, live, viewed, refresh, pin }: {
  meta: StageMeta;
  live: boolean;
  viewed: (meta: StageMeta) => void;
  refresh: number;
  pin: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [report, setReport] = useState<StageReport>();
  const [manual, setManual] = useState<ReportMode>();
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  const [revision, setRevision] = useState(0);
  const id = meta.id;
  useEffect(() => {
    let current = true;
    setFailure(false);
    // Clear the previous language before requesting the new one. The backend may need to
    // translate and cache this report, so showing the old prose during that request is misleading.
    setReport(undefined);
    api.getListeningReport(id, i18n.language).then(({ data }) => {
      if (!current) return;
      if (data.id !== id) setFailure(true);
      else setReport(data);
    }).catch(() => { if (current) setFailure(true); });
    return () => { current = false; };
  }, [id, retry, refresh, i18n.language]);

  useEffect(() => {
    if (!report || !meta.unread) return;
    const mark = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", mark);
      viewed(meta);
    };
    document.addEventListener("visibilitychange", mark);
    const timer = window.setTimeout(mark, 250);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", mark); };
  }, [meta, report, viewed]);

  if (failure) return <Failure retry={() => setRetry((n) => n + 1)} />;
  if (!report) return <div className="py-12 text-center" role="status"><Spin /> {t("loading")}</div>;
  const { content } = report;
  const { mode, view } = reportMode(content, manual);
  const saveDays = (days: number[]) => setReport((previous) => {
    if (!previous) return previous;
    if (!mode) return { ...previous, completedDays: days };
    return { ...previous, completedDaysByView: { ...previous.completedDaysByView, [mode]: days } };
  });
  return (
    <>
      {mode && <ModeSelector content={content} selected={mode} change={(next) => { pin(); setManual(next); }} />}
      <Summary report={report} mode={mode} />
      {mode && mode !== "words" && content.semantic && <MeaningPanel semantic={content.semantic} />}
      <Activities key={mode} report={report} mode={mode} pin={pin} onComplete={saveDays}
        charts={<div className="grid gap-4 lg:grid-cols-2">
          <AbilityChart key={mode} abilities={view?.abilities ?? content.abilities} measured={!!content.sourceCounts} />
          <TrendChart key={live ? revision : "snapshot"} language={report.language} mode={mode} snapshot={live ? undefined : content.trends} />
        </div>}
        onSync={() => { if (live) setRevision((n) => n + 1); }} />
      {mode && view?.adequate && <Recommendations id={id} mode={mode} />}
    </>
  );
}

export default function ListeningReports() {
  const { t, i18n } = useTranslation();
  const [overview, setOverview] = useState<ListeningOverview>();
  const [received, setReceived] = useState(0);
  const [pickedLanguage, setLanguage] = useState("");
  const [pickedStage, setStage] = useState<number>();
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [revision, setRevision] = useState(0);
  const reading = useRef(new Set<number>());
  const reload = () => setRefresh((n) => n + 1);
  const viewed = useCallback(({ id, createdAt }: StageMeta) => {
    // A successful commentary retry can issue an unread revision under the same ID.
    if (reading.current.has(id)) return;
    reading.current.add(id);
    api.readListeningReport(id).then(() => {
      setOverview((prev) => prev && {
        ...prev,
        history: prev.history.map((row) => row.id === id && row.createdAt === createdAt ? { ...row, unread: false } : row),
      });
      window.dispatchEvent(new Event(REPORTS_CHANGED));
    }).catch(() => { /* Retain unread state. The next visit can retry. */ })
      .finally(() => reading.current.delete(id));
  }, []);

  useEffect(() => {
    const queued = () => setRefresh(n => n + 1);
    window.addEventListener(REPORT_QUEUED, queued);
    return () => window.removeEventListener(REPORT_QUEUED, queued);
  }, []);

  // Only poll in the foreground while the server reports an active job. Retry can
  // enrich an existing report without changing its ID, so refresh that detail too.
  useEffect(() => {
    let current = true;
    let timer: number;
    let attempt = 0;
    let pending = false;
    const poll = async () => {
      try {
        const { data } = await api.getListeningReports();
        if (!current) return;
        setOverview(data);
        setReceived(Date.now());
        setError(false);
        const running = data.pending.length > 0 || !!data.historyPending;
        if ((pending && !running) || (refresh > 0 && attempt === 0)) setRevision((n) => n + 1);
        pending = running;
        if (pending && attempt < 12 && !document.hidden) {
          timer = window.setTimeout(poll, Math.min(3000 + attempt++ * 1500, 20_000));
        }
      } catch {
        if (current) setError(true);
      }
    };
    const resume = () => {
      if (!pending) return;
      window.clearTimeout(timer);
      if (!document.hidden) {
        attempt = 0;
        timer = window.setTimeout(poll, 250);
      }
    };
    timer = window.setTimeout(poll, 0);
    document.addEventListener("visibilitychange", resume);
    return () => {
      current = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [refresh]);

  if (!overview) return error ? <Failure retry={reload} /> :
    <div className="grid h-full place-items-center" role="status"><Spin size="large" /></div>;
  const options = reportLanguages(overview);
  const language = options.includes(pickedLanguage) ? pickedLanguage : options[0] ?? "en";
  const progress = overview.languages.find((row) => row.language === language);
  const history = overview.history.filter((m) => m.language === language).sort((a, b) => b.milestone - a.milestone);
  const selected = history.find((m) => m.id === pickedStage) ?? history[0];
  const failed = overview.failed.includes(language) && !overview.pending.includes(language);
  return (
    <div className="custom-scrollbar h-full overflow-y-auto text-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-[1180px] space-y-4 px-1 pb-8 pt-1">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{t("listeningReports")}</h1>
            <CoachHistory language={options.length ? language : undefined} />
            <ReportGuide rules={overview} className="glass-btn !px-3 !py-1.5 !text-xs" />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {!!options.length && (
              <select className={select} aria-label={t("language")} value={language}
                onChange={(e) => { setLanguage(e.target.value); setStage(undefined); }}>
                {options.map((lang) => (
                  <option key={lang} value={lang}>{t(languages[lang] ?? lang)}
                    {overview.history.some((r) => r.language === lang && r.unread) ? " •" : ""}
                  </option>
                ))}
              </select>
            )}
            {selected && (
              <select className={select} aria-label={t("reportArchive")} value={selected.id} onChange={(e) => setStage(+e.target.value)}>
                {history.map((m) => <option key={m.id} value={m.id}>
                  {t("reportStage", { count: m.milestone })} · {reportDate(m.createdAt, i18n.language)}{m.unread ? " •" : ""}
                </option>)}
              </select>
            )}
          </div>
        </header>
        {error && <Failure retry={reload} />}
        {(overview.historyPending || overview.historyFailed) && (
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-500/10 p-3 ${muted}`} role="status">
            <span>{t(overview.historyFailed ? "reportHistoryFailed" : "reportHistoryPending")}</span>
            <button type="button" onClick={reload} className={chip}>{t("reportRefresh")}</button>
          </div>
        )}
        <Progress overview={overview} language={language} refresh={reload} />
        {failed && (overview.exhausted?.includes(language)
          ? <p className={muted} role="status">{t("reportExhausted")}</p>
          : <RetryReport key={language} language={language} reload={reload}
              availableAt={received + (overview.retryAfterSeconds?.[language] ?? 0) * 1000} />)}
        {selected && <StageTimeline history={history} active={selected.id} onSelect={setStage} />}
        {selected ? (
          <Stage key={selected.id} meta={selected} live={overview.full} viewed={viewed} refresh={revision}
            pin={() => { setLanguage(language); setStage(selected.id); }} />
        ) : progress?.preliminary ? (
          <>
            <Preliminary content={progress.preliminary} />
            {overview.full && <TrendChart key={language} language={language} mode="semantic" />}
          </>
        ) : (
          <div className={`grid gap-4 ${overview.full && options.length ? "lg:grid-cols-2" : ""}`}>
            <section className={`${panel} grid place-items-center py-10 text-center`}>
              <div className="max-w-lg space-y-4">
                <span className="inline-flex rounded-2xl bg-indigo-500/10 p-3"><ChartBarIcon className={`h-9 w-9 ${accent}`} /></span>
                <h2 className="text-lg font-semibold">{t("reportEmpty")}</h2>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("reportEmptyNote")}</p>
                <div className="rounded-xl border border-indigo-500/15 bg-indigo-500/5 p-4 text-left">
                  <p className={`text-xs font-medium ${accent}`}>{t("reportExampleLabel")}</p>
                  <p className="mt-2 font-semibold">{t("weakPoint_numbers")} · {t("reportErrorRate", { total: 12, errors: 4, videos: 3 })}</p>
                  <p className="my-1.5 text-sm"><span className="text-rose-700 dark:text-rose-300">fifty</span> → <strong>fifteen</strong></p>
                  <p className={muted}>{t("sentenceTip_teenTy")}</p>
                </div>
                <Link className="glass-btn glass-btn-accent gap-2" to="/dictation/video">{t("videoDictation")} <ArrowRightIcon className="h-4 w-4" /></Link>
              </div>
            </section>
            {overview.full && options.length > 0 && <TrendChart key={language} language={language} />}
          </div>
        )}
      </div>
    </div>
  );
}
