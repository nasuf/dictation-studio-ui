import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/utils/const";
import { LANGUAGE_NAMES, languagesOnOffer } from "@/utils/learningLanguage";

// Asked once, before the first look at the channels: without it they come in every language at once
export default function LanguageChooser({ channels, onPick }: {
  channels: { language: string }[];
  onPick: (language: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal open centered footer={null} width={560} maskClosable={false} onCancel={() => onPick(LANGUAGES.All)}
      title={<span className="text-lg">{t("chooseLearning")}</span>}>
      <p className="text-sm text-gray-600 dark:text-gray-300">{t("chooseLearningNote")}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {languagesOnOffer(channels).map(({ language, count }) => (
          <button key={language} type="button" onClick={() => onPick(language)} lang={language}
            className="rounded-2xl border border-gray-200 bg-white/70 px-4 py-4 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50 focus-visible:border-indigo-500 dark:border-white/10 dark:bg-white/5 dark:hover:border-indigo-400 dark:hover:bg-indigo-500/15">
            <span className="block text-base font-semibold text-gray-900 dark:text-white">{LANGUAGE_NAMES[language]}</span>
            <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{t("chooseLearningCount", { count })}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={() => onPick(LANGUAGES.All)}
        className="mt-4 text-sm text-indigo-700 hover:underline dark:text-indigo-300">{t("chooseLearningAll")}</button>
    </Modal>
  );
}
