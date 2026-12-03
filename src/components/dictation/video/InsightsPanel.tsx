import React, { useEffect, useState } from "react";
import { Button, Spin, Tag } from "antd";
import { LockOutlined, RobotOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { VideoInsights } from "@/utils/type";

interface InsightsPanelProps {
  channelId: string;
  videoId: string;
  // The sentence to explain, or null when no sentence has been revealed yet
  sentenceIndex: number | null;
}

// AI overview and sentence analysis. Analyses are only shown for revealed sentences,
// so they don't give away the answer.
const InsightsPanel: React.FC<InsightsPanelProps> = ({ channelId, videoId, sentenceIndex }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [insights, setInsights] = useState<VideoInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocking, setUnlocking] = useState(false);
  const [showOverview, setShowOverview] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setShowOverview(false);
    api
      .getVideoInsights(channelId, videoId)
      .then((response) => !cancelled && setInsights(response.data))
      .catch(() => !cancelled && setInsights(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [channelId, videoId]);

  if (loading) {
    return (
      <div className="flex justify-center p-4">
        <Spin size="small" />
      </div>
    );
  }
  if (!insights || insights.status !== "ready" || !insights.access) {
    return null;
  }

  const { access, overview } = insights;
  const sentence = sentenceIndex !== null ? insights.sentences?.[sentenceIndex] ?? null : null;
  const sentenceLocked =
    sentenceIndex !== null && access.sentenceLimit !== -1 && sentenceIndex >= access.sentenceLimit;

  const unlockOverview = async () => {
    setUnlocking(true);
    try {
      const response = await api.unlockVideoOverview(channelId, videoId);
      setInsights(response.data);
      setShowOverview(true);
    } catch (error: any) {
      if (error.response?.status === 403 && error.response.data?.access) {
        setInsights(error.response.data);
      }
    } finally {
      setUnlocking(false);
    }
  };

  const upgrade = (
    <Button type="link" size="small" className="px-0" onClick={() => navigate("/profile/upgrade-plan")}>
      {t("aiUpgrade")}
    </Button>
  );

  return (
    <div className="rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50/60 dark:bg-purple-900/20 p-3 text-sm text-gray-800 dark:text-gray-200 space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-purple-700 dark:text-purple-300">
          <RobotOutlined className="mr-1" />
          {t("aiInsights")}
        </span>
        {!access.full && <Tag color="purple">{t("aiTrial")}</Tag>}
      </div>

      {/* Overview */}
      <div>
        {overview ? (
          <>
            <button
              className="text-purple-700 dark:text-purple-300 font-medium"
              onClick={() => setShowOverview(!showOverview)}
            >
              {showOverview ? "▾" : "▸"} {t("aiOverview")}
            </button>
            {showOverview && (
              <div className="mt-2 space-y-2">
                <p>{overview.summary_zh}</p>
                {overview.difficulty && (
                  <p className="text-gray-600 dark:text-gray-400">
                    <Tag color="geekblue">{overview.difficulty.cefr || overview.difficulty.jlpt}</Tag>
                    {overview.difficulty.reason_zh}
                  </p>
                )}
                {!!overview.key_vocabulary?.length && (
                  <ul className="list-disc pl-5 space-y-1">
                    {overview.key_vocabulary.map((v) => (
                      <li key={v.word}>
                        <span className="font-medium">{v.word}</span> {v.meaning_zh}
                      </li>
                    ))}
                  </ul>
                )}
                {!!overview.listening_tips_zh?.length && (
                  <div>
                    <p className="font-medium">{t("aiListeningTips")}</p>
                    <ul className="list-disc pl-5 space-y-1">
                      {overview.listening_tips_zh.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        ) : access.overview.allowed ? null : access.overview.used < access.overview.limit ? (
          <Button size="small" icon={<LockOutlined />} loading={unlocking} onClick={unlockOverview}>
            {t("aiUnlockOverview", {
              left: access.overview.limit - access.overview.used,
              limit: access.overview.limit,
            })}
          </Button>
        ) : (
          <p className="text-gray-600 dark:text-gray-400">
            <LockOutlined className="mr-1" />
            {t("aiOverviewTrialUsed", { limit: access.overview.limit })} {upgrade}
          </p>
        )}
      </div>

      {/* Current sentence */}
      <div className="border-t border-purple-200 dark:border-purple-800 pt-2">
        {sentenceIndex === null ? (
          <p className="text-gray-500 dark:text-gray-400">{t("aiRevealToSee")}</p>
        ) : sentenceLocked ? (
          <p className="text-gray-600 dark:text-gray-400">
            <LockOutlined className="mr-1" />
            {t("aiSentenceTrialUsed", { limit: access.sentenceLimit })} {upgrade}
          </p>
        ) : sentence ? (
          <div className="space-y-2">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("aiSentenceNumber", { number: sentenceIndex + 1 })}
            </p>
            <p>{sentence.translation_zh}</p>
            {sentence.words.length > 0 && (
              <ul className="space-y-1">
                {sentence.words.map((w) => (
                  <li key={w.word}>
                    <span className="font-medium">{w.word}</span>
                    {(w.ipa || w.reading) && (
                      <span className="text-gray-500 dark:text-gray-400 ml-1">{w.ipa || w.reading}</span>
                    )}
                    {w.pos && <span className="text-gray-500 dark:text-gray-400 ml-1">{w.pos}</span>}
                    <span className="ml-1">{w.meaning_zh}</span>
                  </li>
                ))}
              </ul>
            )}
            {sentence.note_zh && <p className="text-gray-600 dark:text-gray-400">💡 {sentence.note_zh}</p>}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default InsightsPanel;
