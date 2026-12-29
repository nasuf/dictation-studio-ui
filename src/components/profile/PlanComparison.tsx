import { CheckIcon, ChevronDownIcon, MinusIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { PLAN_COMPARISON } from "@/utils/const";
import type { packLimits } from "@/utils/pack";
import PackPreview from "./PackPreview";

interface Props {
  limits: ReturnType<typeof packLimits>;
  // For lifetime members: only the AI features, which is what they can add
  aiOnly?: boolean;
}

/** What is free and what is paid, once for all plans, and the fine print for those who open it. */
export default function PlanComparison({ limits, aiOnly }: Props) {
  const { t } = useTranslation();
  const cell = (key: string) =>
    key === "cmpIncluded" ? (
      <>
        <CheckIcon aria-hidden="true" className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        <span className="sr-only">{t(key)}</span>
      </>
    ) : key ? (
      t(key, limits)
    ) : (
      <>
        <MinusIcon aria-hidden="true" className="h-5 w-5 text-slate-400" />
        <span className="sr-only">{t("cmpNotIncluded")}</span>
      </>
    );

  return (
    <section aria-labelledby="plan-comparison" className="mx-auto mt-8 max-w-5xl">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="plan-comparison" className="text-lg font-semibold text-slate-900 dark:text-white">{t("cmpTitle")}</h3>
        <PackPreview />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
        <table className="w-full text-left text-sm text-slate-700 dark:text-slate-200">
          <thead className="bg-gray-50 text-slate-900 dark:bg-gray-900/40 dark:text-white">
            <tr>
              <th scope="col" className="w-[44%] px-5 py-3 font-medium"><span className="sr-only">{t("cmpFeature")}</span></th>
              <th scope="col" className="px-3 py-3 font-medium">{t("cmpFree")}</th>
              <th scope="col" className="px-3 py-3 font-semibold">{t(aiOnly ? "cmpPaidAi" : "cmpPaid")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {PLAN_COMPARISON.slice(aiOnly ? 1 : 0).map(([feature, free, paid]) => (
              <tr key={feature}>
                <th scope="row" className="px-5 py-2.5 font-normal">{t(feature)}</th>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                  {/* Without the row on dictation there are no videos yet to be "the same" as */}
                  {cell(aiOnly && free === "cmpMeaningFree" ? "cmpDictationFree" : free)}
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white">{cell(paid)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="group mt-3 text-sm text-slate-600 dark:text-slate-300">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded py-1 hover:text-slate-900 dark:hover:text-white [&::-webkit-details-marker]:hidden">
          {t("cmpRules")}
          <ChevronDownIcon aria-hidden="true" className="h-4 w-4 transition group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-6">
          <li>{t("packMetering")}</li>
          <li>{t("packReportRules")}</li>
          {!aiOnly && <li>{t("cmpReportMixed")}</li>}
          <li>{t("packEarlyReview")}</li>
          <li>{t("packReviewRules", limits)}</li>
          <li>{t("packAvailability")}</li>
        </ul>
      </details>
    </section>
  );
}
