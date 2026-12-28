import type { ReactNode } from "react";
import { MagnifyingGlassIcon, PlayIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import type { DifferenceCause } from "@/utils/differenceCauses";
import type { Diagnosis, Evidence } from "@/utils/listeningTypes";

const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";
const SHOWN = 4;

// How the differences look, how sentence length and replays relate to them, and what a second listen solves
export default function DiagnosisPanel({ diagnosis, examples, practise, busy }: {
  diagnosis: Diagnosis;
  examples: (evidence: Evidence[]) => ReactNode;
  practise: (cause: DifferenceCause) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const { causes, length, listens, second } = diagnosis;
  if (!causes.length && !listens) return null;
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white/80 p-4 lg:p-5 dark:border-white/10 dark:bg-white/[.04]">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <MagnifyingGlassIcon className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />{t("reportDiagnosis")}
      </h2>
      <p className={`mt-1 ${muted}`}>{t("reportDiagnosisRule", { count: diagnosis.count, differing: diagnosis.differing })}</p>
      <ul className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
        {causes.slice(0, SHOWN).map((item) => (
          <li key={item.key} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 last:pb-0">
            <div className="min-w-[12rem] flex-1 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h3 className="font-semibold">{t("reportCause_" + item.key)}</h3>
                <span className={`tabular-nums ${muted}`}>{t("reportCauseCount", { sentences: item.sentences, share: item.share })}</span>
              </div>
              <div aria-hidden className="h-1.5 max-w-sm overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${item.share}%` }} />
              </div>
              <p className="break-words text-sm leading-relaxed">{t("reportCauseTip_" + item.key)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {examples(item.evidence)}
              {item.key !== "spelling" && (
                <button type="button" disabled={busy} onClick={() => practise(item.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-500/20 disabled:opacity-50 dark:text-indigo-200">
                  <PlayIcon className="h-4 w-4" />{t("coachDrill")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1.5 rounded-xl bg-slate-100/80 px-3 py-2.5 text-sm leading-relaxed dark:bg-black/20">
        {length && <p>{t("reportLength", {
          limit: length.limit, shortTotal: length.short.total, shortGaps: length.short.gaps,
          longTotal: length.long.total, longGaps: length.long.gaps,
        })}</p>}
        {listens && <p>{t("reportListens", listens)}</p>}
        {second ? <>
          <p>{t("reportSecond", second)}</p>
          {second.persistent.length > 0 && <p>{t("reportSecondKept", {
            causes: second.persistent.map(({ key }) => t("reportCause_" + key)).join(" · "),
          })}</p>}
        </> : <p>{t("reportSecondHint", { setting: t("afterMistake"), option: t("afterMistake_listen") })}</p>}
      </div>
    </section>
  );
}
