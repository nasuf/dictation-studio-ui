import { useState } from "react";
import { ArrowRightIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { AI_PACK_FEATURES, AI_TRIAL_FEATURES } from "@/utils/const";
import type { packLimits } from "@/utils/pack";

interface Props {
  limits: ReturnType<typeof packLimits>;
}

// A local illustration. Looking at a plan never opens a video or consumes a trial.
export default function PackPreview({ limits }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="group flex flex-wrap items-center justify-between gap-2 w-full max-w-3xl mx-auto rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-4 py-3 text-left transition-colors hover:border-indigo-400 dark:bg-indigo-950/40 dark:border-indigo-700/60 dark:hover:border-indigo-400"
      >
        <span className="flex items-start gap-3 flex-1 min-w-[190px]">
          <SparklesIcon aria-hidden="true" className="w-5 h-5 shrink-0 text-indigo-600 dark:text-indigo-300 mt-0.5" />
          <span>
            <span className="block text-sm font-semibold text-slate-900 dark:text-white">{t("packHeadline")}</span>
            <span className="block text-sm mt-0.5 text-slate-600 dark:text-slate-300">{t("packIntro")}</span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
          {t("packShowPreview")}
          <ArrowRightIcon aria-hidden="true" className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
        </span>
      </button>
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        title={t("packShowPreview")}
        footer={null}
        width={720}
        centered
        styles={{ body: { maxHeight: "72vh", overflowY: "auto" } }}
      >
        <div className="space-y-4 pr-2 py-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 p-4">
            <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">{t("packSample")}</p>
            <p className="mt-2 text-base font-medium" lang="en">
              The price fell by <span className="text-indigo-700 dark:text-indigo-300">fifteen</span> percent.
            </p>
            <p className="mt-1">{t("packSampleAnswer")}</p>
            <p className="mt-2">{t("packSampleFeedback")}</p>
          </div>
          <section className="space-y-1.5">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t("packStageTitle")}</h3>
            <p>{t("packStageText")}</p>
            <p className="text-sm text-indigo-700 dark:text-indigo-300">{t("packEarlyReview")}</p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{t("packReportRules")}</p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{t("packReviewRules", limits)}</p>
          </section>
          <dl className="space-y-2.5">
            {["Preview", "Vocabulary", "Compare", "Combined", "Practice"].map((stage) => (
              <div key={stage} className="grid sm:grid-cols-[9rem_minmax(0,1fr)] gap-x-4">
                <dt className="font-semibold text-slate-900 dark:text-white">{t(`pack${stage}Title`)}</dt>
                <dd>{t(`pack${stage}Text`)}</dd>
              </div>
            ))}
          </dl>
          <table className="w-full table-fixed text-left text-sm text-slate-800 dark:text-slate-200">
            <thead className="border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th scope="col" className="py-2">{t("packTrial")}</th>
                <th scope="col" className="py-2 pl-3 text-indigo-700 dark:text-indigo-300">{t("packFull")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {AI_PACK_FEATURES.map((feature, index) => (
                <tr key={feature}>
                  <td className="py-1.5 pr-3">{t(AI_TRIAL_FEATURES[index], limits)}</td>
                  <td className="py-1.5 pl-3">{t(feature, limits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>{t("packMetering")}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t("packAvailability")}</p>
        </div>
      </Modal>
    </>
  );
}
