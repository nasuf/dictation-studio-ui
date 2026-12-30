import { useState } from "react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { Modal } from "antd";
import { useTranslation } from "react-i18next";

// A local illustration. Looking at a plan never opens a video or consumes a trial.
export default function PackPreview() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
      >
        <SparklesIcon aria-hidden="true" className="h-4 w-4" />
        {t("planExample")}
      </button>
      <Modal
        open={open}
        onCancel={() => setOpen(false)}
        title={t("planExample")}
        footer={null}
        width={720}
        centered
        className="pack-preview-modal"
        styles={{ body: { maxHeight: "72vh", overflowY: "auto" } }}
      >
        <div className="space-y-5 pr-2 py-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          <div className="rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5 dark:border-indigo-500/25 dark:from-indigo-950/70 dark:via-neutral-900 dark:to-violet-950/40">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">{t("packSample")}</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[.06]">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t("packSampleOriginal")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white" lang="en">The price fell by <span className="rounded-md bg-emerald-100 px-1.5 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">fifteen</span> percent.</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/25 dark:bg-rose-500/10">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{t("packSampleYourAnswer")}</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">{t("packSampleAnswer")}</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl bg-indigo-600 p-4 text-white shadow-lg shadow-indigo-500/20">
              <p className="text-xs font-semibold text-indigo-100">AI · {t("packSampleFeedbackTitle")}</p>
              <p className="mt-1.5 leading-relaxed">{t("packSampleFeedback")}</p>
            </div>
          </div>
          <section className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 dark:border-white/10 dark:bg-white/[.04]">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t("packStageTitle")}</h3>
            <p className="mt-1.5">{t("packStageText")}</p>
          </section>
          <div className="grid gap-3 md:grid-cols-2">
            {["Preview", "Vocabulary", "Compare", "Combined", "Practice"].map((stage, index) => (
              <article key={stage} className="rounded-xl border border-slate-200/80 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[.04]">
                <div className="flex items-center gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-500/10 text-xs font-bold text-indigo-700 dark:text-indigo-300">{index + 1}</span><h4 className="font-semibold text-slate-900 dark:text-white">{t(`pack${stage}Title`)}</h4></div>
                <p className="mt-2 pl-10">{t(`pack${stage}Text`)}</p>
              </article>
            ))}
          </div>
        </div>
      </Modal>
    </>
  );
}
