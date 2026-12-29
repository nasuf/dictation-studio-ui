import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { AiUsage } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

const ITEMS = [
  ["semantic_dictation", "usageSemantic"],
  ["dictation_summary", "usageSummary"],
  ["shadowing", "usageVoice"],
  ["report_retry", "usageRetry"],
] as const;

/** What is left of every AI allowance, and when it starts again. Shows nothing if that can't be loaded. */
export default function AiUsageCard({ refresh }: { refresh?: unknown }) {
  const { t } = useTranslation();
  const [usage, setUsage] = useState<AiUsage | null>(null);
  useEffect(() => {
    let live = true;
    api
      .getAiUsage()
      .then((response) => live && setUsage(response.data))
      .catch((error) => console.error("Error loading the AI usage:", error));
    return () => {
      live = false;
    };
  }, [refresh]);
  if (!usage) return null;

  return (
    <section aria-labelledby="ai-usage" className="mx-auto mb-5 max-w-5xl rounded-2xl border border-gray-200 bg-white px-5 py-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="ai-usage" className="font-semibold text-slate-900 dark:text-white">{t("usageTitle")}</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {usage.resetsAt ? t("usageResets", { date: formatTimestamp(usage.resetsAt, "date") }) : t("usageOnce")}
        </p>
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(([kind, label]) => {
          const { used, limit } = usage.items[kind];
          const share = Math.min(1, used / limit);
          return (
            <li key={kind}>
              <p className="flex items-baseline justify-between gap-2 text-sm text-slate-600 dark:text-slate-300">
                {t(kind === "semantic_dictation" && !usage.full ? "usageVideos" : label)}
                <span className="font-medium tabular-nums text-slate-900 dark:text-white">{used} / {limit}</span>
              </p>
              <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className={`h-full rounded-full ${share >= 1 ? "bg-rose-500" : share >= 0.8 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${share * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
