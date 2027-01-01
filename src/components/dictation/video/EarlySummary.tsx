import type { ReactNode } from "react";
import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { focusRows } from "@/utils/coach";
import { causeKey, causeTipKey } from "@/utils/differenceCauses";
import type { DictationAnalysis } from "@/utils/weakPoints";

const RETRY = 3;

// A first look back after ten sentences, long before the full summary: worked out here, nothing is spent on it
export default function EarlySummary({ open, analysis, language, onContinue, onRetry, report }: {
  open: boolean;
  analysis: DictationAnalysis;
  language?: string;
  onContinue: () => void;
  onRetry: (indexes: number[]) => void;
  report?: ReactNode;
}) {
  const { t } = useTranslation();
  const rows = focusRows(analysis).slice(0, RETRY);
  const cause = analysis.causes[0];
  return (
    <Modal open={open} onCancel={onContinue} footer={null} width={520} centered title={t("earlySummaryTitle", { count: analysis.answered })}>
      <div className="space-y-4 pt-1 text-sm text-gray-800 dark:text-gray-100">
        <div className="glass flex items-baseline gap-3 rounded-2xl px-4 py-3">
          <span className="text-3xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">{analysis.accuracy}%</span>
          <span className="text-gray-600 dark:text-gray-300">{t("summaryAccuracy")}</span>
        </div>
        {!rows.length && <p>{t("earlySummaryPerfect")}</p>}
        {cause && (
          <section>
            <h3 className="font-semibold">{t("earlySummaryCause", { cause: t(causeKey(cause.key, language)), count: cause.indexes.length })}</h3>
            <p className="mt-1 text-gray-600 dark:text-gray-300">{t(causeTipKey(cause.key, language))}</p>
          </section>
        )}
        {rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.index} className="border-l-2 border-rose-300 pl-2.5 dark:border-rose-700">
                <p>{row.correct}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{t("summaryYouTyped")}: {row.typed}</p>
              </li>
            ))}
          </ul>
        )}
        {report}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <button type="button" className="glass-btn !text-sm" onClick={onContinue}>{t("earlySummaryContinue")}</button>
          {rows.length > 0 && (
            <button type="button" className="glass-btn glass-btn-accent !text-sm" onClick={() => onRetry(rows.map((row) => row.index))}>
              {t("coachStart", { count: rows.length })}
            </button>
          )}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("earlySummaryLater")}</p>
      </div>
    </Modal>
  );
}
