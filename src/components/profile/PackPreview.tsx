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
          </section>
          <dl className="space-y-2.5">
            {["Preview", "Vocabulary", "Compare", "Combined", "Practice"].map((stage) => (
              <div key={stage} className="grid sm:grid-cols-[9rem_minmax(0,1fr)] gap-x-4">
                <dt className="font-semibold text-slate-900 dark:text-white">{t(`pack${stage}Title`)}</dt>
                <dd>{t(`pack${stage}Text`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Modal>
    </>
  );
}
