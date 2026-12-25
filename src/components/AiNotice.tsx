import React from "react";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { AI_MODEL } from "@/utils/const";
import { sitePage } from "@/utils/sitePages";

// Says that what it stands next to comes from AI, and which model made it. Every view that shows AI text
// or AI scores has one.
const AiNotice: React.FC<{ className?: string }> = ({ className = "" }) => {
  const { t, i18n } = useTranslation();
  return (
    <p className={`text-xs leading-relaxed text-gray-600 dark:text-gray-400 ${className}`}>
      <SparklesIcon aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
      {t("aiNotice")}{" "}
      <a
        href={sitePage("/pricing#ai-models", i18n.language)}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-2 hover:text-gray-900 dark:hover:text-white"
      >
        {t("aiNoticeModel", { model: AI_MODEL })}
      </a>
    </p>
  );
};

export default AiNotice;
