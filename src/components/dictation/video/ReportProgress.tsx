import { ChartBarIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useOpenReports } from "@/hooks/useOpenReports";
import type { ReportGoal } from "@/utils/reportMetrics";

// At the end of a practice: what the listening report is good for, and how far it is
export default function ReportProgress({ goal }: { goal: ReportGoal | null }) {
  const { t } = useTranslation();
  const openReports = useOpenReports();
  if (!goal) return null;
  const ready = !goal.left && !goal.sentences;
  return (
    <section className="flex items-start gap-3 rounded-2xl bg-indigo-500/[.07] px-4 py-3 text-sm dark:bg-indigo-400/10">
      <ChartBarIcon className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-300" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-medium text-gray-900 dark:text-gray-100">
          {ready ? t("reportGoalReady") : goal.left ? t("reportGoalVideos", { count: goal.left }) : t("reportGoalSentences", { count: goal.sentences })}
        </p>
        {!ready && (
          <div className="flex items-center gap-1.5" role="img" aria-label={t("reportGoalRail", { done: goal.done, total: goal.total })}>
            {Array.from({ length: goal.total }, (_, i) => (
              <span key={i} className={`h-1.5 max-w-10 flex-1 rounded-full ${i < goal.done ? "bg-indigo-500 dark:bg-indigo-400" : "bg-gray-300 dark:bg-gray-600"}`} />
            ))}
          </div>
        )}
        <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400">
          {t(ready ? "reportGoalReadyText" : "reportGoalWhat")}
          {!ready && goal.here > 0 && ` ${t("reportGoalHere", { count: goal.here })}`}
        </p>
      </div>
      <button type="button" onClick={openReports} className="shrink-0 text-xs text-indigo-700 hover:underline dark:text-indigo-300">
        {t("reportGoalMore")} →
      </button>
    </section>
  );
}
