import { useState } from "react";
import { Alert, Button, Tag, message } from "antd";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { api } from "@/api/api";
import { setLanguageChosen, setSelectedLanguage } from "@/redux/navigationSlice";
import type { RootState } from "@/redux/store";
import { updateDictationConfig } from "@/redux/userSlice";
import { LANGUAGES } from "@/utils/const";
import { forgetLearningLanguage } from "@/utils/learningLanguage";

// Shows the new-user guide to the admin again, on their own account only
export default function GuideReset() {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const seen = useSelector((state: RootState) => !!state.user.userInfo?.dictation_config?.guide_seen);
  const [busy, setBusy] = useState<"guide" | "all">();

  const reset = async (which: "guide" | "all") => {
    const config = which === "all" ? { guide_seen: false, learning_language: "" } : { guide_seen: false };
    setBusy(which);
    try {
      await api.saveUserConfig({ dictation_config: config });
    } catch {
      message.error(t("guideResetFailed"));
      setBusy(undefined);
      return;
    }
    dispatch(updateDictationConfig(config));
    if (which === "all") {
      forgetLearningLanguage();
      dispatch(setSelectedLanguage(LANGUAGES.All));
      dispatch(setLanguageChosen(false));
    }
    message.success(t("guideResetDone"));
    navigate("/dictation/video");
  };

  return (
    <div className="custom-scrollbar h-full overflow-y-auto p-6 text-gray-900 dark:text-white">
      <div className="max-w-2xl space-y-5">
        <header>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            {t("guideReset")}
            <Tag color={seen ? "green" : "gold"}>{t(seen ? "guideResetSeen" : "guideResetDue")}</Tag>
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("guideResetDesc")}</p>
        </header>
        <Alert type="info" showIcon message={t("guideResetNote")} />
        <div className="flex flex-wrap gap-3">
          <Button type="primary" loading={busy === "guide"} disabled={!!busy} onClick={() => reset("guide")}>{t("guideResetOnly")}</Button>
          <Button loading={busy === "all"} disabled={!!busy} onClick={() => reset("all")}>{t("guideResetAll")}</Button>
        </div>
      </div>
    </div>
  );
}
