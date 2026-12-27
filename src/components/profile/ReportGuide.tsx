import { useState } from "react";
import { Modal } from "antd";
import { QuestionMarkCircleIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

export interface ReportRules {
  interval: number;
  minSentences: number;
  minPerVideo: number;
  stages?: { early: number; full: number };
}

// What the server applies (insights/listening_reports.py, listening_diagnosis.py), for pages that have not asked it
const RULES: ReportRules = { interval: 5, minSentences: 50, minPerVideo: 5 };
export const STAGES = { early: 50, full: 150 };

const muted = "text-sm leading-relaxed text-slate-600 dark:text-slate-300";

// The three kinds of review: when each appears, what it holds, and how much it can conclude
export default function ReportGuide({ rules = RULES, className }: { rules?: ReportRules; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const stages = rules.stages ?? STAGES;
  const kinds = [
    { name: t("reportGuideVideo"), when: t("reportGuideVideoWhen"), get: t("reportGuideVideoGet") },
    { name: t("reportPreliminary"), when: t("reportGuideMeaningWhen"), get: t("reportGuideMeaningGet") },
    {
      name: t("reportGuideReport"), get: t("reportGuideReportGet"),
      when: `${t("reportGuideReportWhen", { interval: rules.interval, min: rules.minSentences })} ${t("reportRuleTiming")}`,
    },
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
        <QuestionMarkCircleIcon className="h-4 w-4 shrink-0" />{t("reportGuide")}
      </button>
      <Modal open={open} onCancel={() => setOpen(false)} footer={null} width={680} centered title={t("reportGuide")}
        styles={{ body: { maxHeight: "76vh", overflowY: "auto" } }}>
        <p className={muted}>{t("reportGuideIntro")}</p>
        <ul className="mt-3 space-y-2">
          {kinds.map(({ name, when, get }) => (
            <li key={name} className="rounded-xl border border-slate-200/80 p-3.5 dark:border-white/10">
              <h3 className="font-semibold">{name}</h3>
              <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                <dt className="whitespace-nowrap text-sm font-medium text-indigo-700 dark:text-indigo-300">{t("reportGuideWhen")}</dt>
                <dd className={muted}>{when}</dd>
                <dt className="whitespace-nowrap text-sm font-medium text-indigo-700 dark:text-indigo-300">{t("reportGuideGet")}</dt>
                <dd className={muted}>{get}</dd>
              </dl>
            </li>
          ))}
        </ul>
        <h3 className="mt-5 font-semibold">{t("reportGuideStages")}</h3>
        <ol className="mt-2 grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((stage) => (
            <li key={stage} className="rounded-xl bg-indigo-500/[.07] p-3">
              <p className="text-sm font-semibold text-indigo-800 dark:text-indigo-200">{t("reportStageName_" + stage)}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{t("reportStageText_" + stage, stages)}</p>
            </li>
          ))}
        </ol>
        <p className={`mt-3 ${muted}`}>{t("reportGuideSkill")}</p>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("reportGuideTerms", { per: rules.minPerVideo })}</p>
      </Modal>
    </>
  );
}

// How many complete answers there are, against the points where a report may conclude more
export function EvidenceLadder({ complete, stages = STAGES }: { complete: number; stages?: { early: number; full: number } }) {
  const { t } = useTranslation();
  const reached = complete >= stages.full ? 2 : complete >= stages.early ? 1 : 0;
  // The first step takes a third of the bar, so that early progress shows
  const share = complete < stages.early ? complete / stages.early / 3
    : Math.min(1, 1 / 3 + (complete - stages.early) / (stages.full - stages.early) * 2 / 3);
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">{t("reportLadder", { count: complete })}</span>
        <span className="font-semibold text-indigo-700 dark:text-indigo-300">{t("reportStageName_" + reached)}</span>
      </div>
      <div aria-hidden className="relative mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700">
        <div className="h-full rounded-full bg-teal-500" style={{ width: `${share * 100}%` }} />
        <span className="absolute left-1/3 top-1/2 h-3 w-0.5 -translate-y-1/2 rounded bg-slate-400 dark:bg-slate-500" />
      </div>
      <div className="relative mt-1 h-4 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
        <span className="absolute left-1/3 -translate-x-1/2 whitespace-nowrap">{stages.early} · {t("reportStageName_1")}</span>
        <span className="absolute right-0 whitespace-nowrap">{stages.full} · {t("reportStageName_2")}</span>
      </div>
    </div>
  );
}
