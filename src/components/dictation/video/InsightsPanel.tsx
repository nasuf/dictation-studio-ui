import React, { useEffect, useRef, useState } from "react";
import { Button, Spin, Tag } from "antd";
import { CloseOutlined, LockOutlined, RobotOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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

const SPRING = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const;

// AI overview and sentence analysis as a popover floating over the top-left corner of the video.
// Place it inside a `relative` wrapper around the player. Analyses are only shown for revealed
// sentences, so they don't give away the answer.
const InsightsPanel: React.FC<InsightsPanelProps> = ({ channelId, videoId, sentenceIndex }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [insights, setInsights] = useState<VideoInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocking, setUnlocking] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"sentence" | "overview">("sentence");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setOpen(false);
    api
      .getVideoInsights(channelId, videoId)
      .then((response) => !cancelled && setInsights(response.data))
      .catch(() => !cancelled && setInsights(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [channelId, videoId]);

  // Clicking anywhere else closes the popover
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  if (loading || !insights || insights.status !== "ready" || !insights.access) {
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

  const item = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 8 },
    show: { opacity: 1, y: 0 },
  };

  const sentenceView =
    sentenceIndex === null ? (
      <p className="text-gray-500 dark:text-gray-400">{t("aiRevealToSee")}</p>
    ) : sentenceLocked ? (
      <p className="text-gray-600 dark:text-gray-400">
        <LockOutlined className="mr-1" />
        {t("aiSentenceTrialUsed", { limit: access.sentenceLimit })} {upgrade}
      </p>
    ) : sentence ? (
      <motion.div
        key={sentenceIndex}
        className="space-y-2"
        initial="hidden"
        animate="show"
        transition={{ staggerChildren: 0.05 }}
      >
        <motion.p variants={item} className="text-xs text-gray-500 dark:text-gray-400">
          {t("aiSentenceNumber", { number: sentenceIndex + 1 })}
        </motion.p>
        <motion.p variants={item} className="text-[15px] leading-relaxed">
          {sentence.translation_zh}
        </motion.p>
        {sentence.words.map((w) => (
          <motion.div
            key={w.word}
            variants={item}
            className="rounded-lg bg-purple-100/70 dark:bg-purple-900/40 px-2.5 py-1.5"
          >
            <span className="font-semibold text-purple-800 dark:text-purple-200">{w.word}</span>
            {(w.ipa || w.reading) && (
              <span className="text-gray-500 dark:text-gray-400 ml-1.5">{w.ipa || w.reading}</span>
            )}
            {w.pos && <span className="text-gray-500 dark:text-gray-400 ml-1.5">{w.pos}</span>}
            <span className="ml-1.5">{w.meaning_zh}</span>
          </motion.div>
        ))}
        {sentence.note_zh && (
          <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
            💡 {sentence.note_zh}
          </motion.p>
        )}
      </motion.div>
    ) : null;

  const overviewView = overview ? (
    <motion.div className="space-y-2" initial="hidden" animate="show" transition={{ staggerChildren: 0.05 }}>
      <motion.p variants={item} className="leading-relaxed">
        {overview.summary_zh}
      </motion.p>
      {overview.difficulty && (
        <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
          <Tag color="purple">{overview.difficulty.cefr || overview.difficulty.jlpt}</Tag>
          {overview.difficulty.reason_zh}
        </motion.p>
      )}
      {overview.key_vocabulary?.map((v) => (
        <motion.div
          key={v.word}
          variants={item}
          className="rounded-lg bg-purple-100/70 dark:bg-purple-900/40 px-2.5 py-1.5"
        >
          <span className="font-semibold text-purple-800 dark:text-purple-200">{v.word}</span>
          <span className="ml-1.5">{v.meaning_zh}</span>
        </motion.div>
      ))}
      {!!overview.listening_tips_zh?.length && (
        <motion.div variants={item}>
          <p className="font-medium text-purple-700 dark:text-purple-300">{t("aiListeningTips")}</p>
          <ul className="list-disc pl-5 space-y-1">
            {overview.listening_tips_zh.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </motion.div>
      )}
    </motion.div>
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
  );

  const hasNewSentence = !!sentence && !sentenceLocked;

  return (
    <div ref={rootRef} className="absolute top-2 left-2 z-40 max-w-[calc(100%-1rem)]">
      <AnimatePresence initial={false} mode="popLayout">
        {!open ? (
          <motion.button
            key="pill"
            layoutId="ai-insights"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            whileHover={reduceMotion ? undefined : { scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING}
            style={{ borderRadius: 999 }}
            className="relative flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-purple-700 dark:text-purple-200 bg-white/85 dark:bg-gray-900/75 backdrop-blur-md border border-purple-200 dark:border-purple-700 shadow-lg shadow-purple-500/20"
          >
            <RobotOutlined />
            {t("aiInsights")}
            {!access.full && (
              <span className="text-[10px] px-1.5 rounded-full bg-purple-100 dark:bg-purple-800/70">
                {t("aiTrial")}
              </span>
            )}
            {hasNewSentence && (
              <motion.span
                key={sentenceIndex}
                className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-purple-500"
                initial={{ scale: 0 }}
                animate={reduceMotion ? { scale: 1 } : { scale: [0, 1.4, 1], opacity: [1, 0.9, 1] }}
                transition={{ duration: 0.5 }}
              />
            )}
          </motion.button>
        ) : (
          <motion.div
            key="card"
            layoutId="ai-insights"
            transition={SPRING}
            style={{ borderRadius: 16 }}
            className="relative w-[min(380px,calc(100vw-2rem))] text-sm text-gray-800 dark:text-gray-100 bg-white/90 dark:bg-gray-900/85 backdrop-blur-xl border border-purple-200 dark:border-purple-700/80 shadow-2xl shadow-purple-500/25 overflow-hidden"
          >
            {/* Slow breathing glow while the popover is open */}
            {!reduceMotion && (
              <motion.div
                aria-hidden
                className="pointer-events-none absolute -inset-20 bg-[radial-gradient(circle_at_20%_0%,rgba(168,85,247,0.22),transparent_55%)] dark:bg-[radial-gradient(circle_at_20%_0%,rgba(168,85,247,0.30),transparent_55%)]"
                animate={{ opacity: [0.6, 1, 0.6], rotate: [0, 8, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            <motion.div
              className="relative"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.2 }}
            >
              <div className="flex items-center justify-between px-3 pt-3">
                <span className="font-semibold text-purple-700 dark:text-purple-300">
                  <RobotOutlined className="mr-1" />
                  {t("aiInsights")}
                  {!access.full && (
                    <Tag color="purple" className="ml-2">
                      {t("aiTrial")}
                    </Tag>
                  )}
                </span>
                <button
                  onClick={() => setOpen(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-gray-500 hover:text-purple-700 hover:bg-purple-100 dark:text-gray-400 dark:hover:text-purple-200 dark:hover:bg-purple-900/60 transition-colors"
                >
                  <CloseOutlined />
                </button>
              </div>

              <div className="relative flex mx-3 mt-2 p-0.5 rounded-full bg-purple-100/80 dark:bg-purple-900/50">
                {(["sentence", "overview"] as const).map((key) => (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={`relative flex-1 py-1 text-xs font-medium rounded-full transition-colors ${
                      tab === key ? "text-white" : "text-purple-700 dark:text-purple-300"
                    }`}
                  >
                    {tab === key && (
                      <motion.span
                        layoutId="ai-insights-tab"
                        className="absolute inset-0 rounded-full bg-purple-600 dark:bg-purple-500"
                        transition={SPRING}
                      />
                    )}
                    <span className="relative">
                      {key === "sentence" ? t("aiCurrentSentence") : t("aiOverview")}
                    </span>
                  </button>
                ))}
              </div>

              <div className="px-3 py-3 max-h-[min(60vh,420px)] overflow-y-auto custom-scrollbar">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={tab}
                    initial={{ opacity: 0, x: reduceMotion ? 0 : tab === "sentence" ? -12 : 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: reduceMotion ? 0 : tab === "sentence" ? -12 : 12 }}
                    transition={{ duration: 0.18 }}
                  >
                    {tab === "sentence" ? sentenceView : overviewView}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {loading && <Spin size="small" />}
    </div>
  );
};

export default InsightsPanel;
