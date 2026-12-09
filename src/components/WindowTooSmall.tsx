import React from "react";
import { useTranslation } from "react-i18next";
import { ExpandOutlined } from "@ant-design/icons";

// Shown instead of the app on screens narrower than an iPad mini (744px),
// and on phones turned sideways. The app only lays out for tablets and up.
const WindowTooSmall: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 px-8">
      <div className="max-w-xs text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900">
          <ExpandOutlined className="text-2xl" />
        </div>
        <h1 className="mb-3 text-xl font-semibold text-neutral-900 dark:text-neutral-100">
          {t("windowTooSmall")}
        </h1>
        <p className="text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
          {t("windowTooSmallHint")}
        </p>
      </div>
    </div>
  );
};

export default WindowTooSmall;
