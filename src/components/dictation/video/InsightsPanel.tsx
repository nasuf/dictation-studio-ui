import React, { useEffect, useRef, useState } from "react";
import { Button, Tag, message } from "antd";
import { CloseOutlined, CrownOutlined, LoadingOutlined, LockOutlined, RobotOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useExplanationLanguage, useSaveExplanationLanguage } from "@/hooks/useExplanationLanguage";
import ExplanationLanguageDropdown from "@/components/ExplanationLanguageDropdown";
import { api } from "@/api/api";
import { VideoInsights } from "@/utils/type";

interface InsightsPanelProps {
  channelId: string;
  videoId: string;
  insights: VideoInsights | null;
  onChange: (insights: VideoInsights) => void;
  // Where the button sits; by default over the video's top-left corner
  className?: string;
}

export const POPOVER_SPRING = { type: "spring", stiffness: 380, damping: 30, mass: 0.8 } as const;

// Slow breathing purple glow behind an open AI card
export const AiGlow: React.FC = () => {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute -inset-20 bg-[radial-gradient(circle_at_20%_0%,rgba(168,85,247,0.22),transparent_55%)] dark:bg-[radial-gradient(circle_at_20%_0%,rgba(168,85,247,0.30),transparent_55%)]"
      animate={{ opacity: [0.6, 1, 0.6], rotate: [0, 8, 0] }}
      transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
    />
  );
};

export const AI_CARD_CLASS =
  "relative text-sm text-gray-800 dark:text-gray-100 bg-white/90 dark:bg-gray-900/85 backdrop-blur-xl border border-purple-200 dark:border-purple-700/80 shadow-2xl shadow-purple-500/25 overflow-hidden rounded-2xl";

// The way to the plans page wherever a trial or quota runs low: a small gradient pill
export const UpgradeLink: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate("/profile/upgrade-plan")}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium text-white bg-gradient-to-r from-purple-500 to-indigo-500 shadow-sm shadow-purple-500/30 hover:brightness-110 active:scale-95 transition"
    >
      <CrownOutlined />
      {label ?? t("aiUpgrade")}
    </button>
  );
};

// What is left of a small allowance, one dot per use: purple while there is room, amber when
// nearly used up, rose when gone. Large allowances (members) show no dots.
export const QuotaDots: React.FC<{ used: number; limit: number }> = ({ used, limit }) => {
  if (limit <= 0 || limit > 10) return null;
  const left = Math.max(0, limit - used);
  const tone = left === 0 ? "bg-rose-500" : left <= Math.ceil(limit * 0.2) ? "bg-amber-500" : "bg-purple-500";
  return (
    <span className="inline-flex items-center gap-[3px]" aria-hidden>
      {Array.from({ length: limit }, (_, i) => (
        <span
          key={i}
          className={`w-1.5 h-1.5 rounded-full transition-colors duration-500 ${
            i < left ? tone : "bg-gray-300 dark:bg-gray-600"
          }`}
        />
      ))}
    </span>
  );
};

// The video overview as a popover floating over the top-left corner of the video.
// Place it inside a `relative` wrapper around the player.
const InsightsPanel: React.FC<InsightsPanelProps> = ({
  channelId,
  videoId,
  insights,
  onChange,
  className = "absolute top-2 left-2 z-40 max-w-[calc(100%-1rem)]",
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const explanationLanguage = useExplanationLanguage();
  const saveExplanationLanguage = useSaveExplanationLanguage();
  const [unlocking, setUnlocking] = useState(false);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [channelId, videoId]);

  // Clicking anywhere else or pressing Escape closes the popover
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      // The language menu renders outside the popover, at the end of the page
      if (target.closest?.(".rail-dropdown")) return;
      if (rootRef.current && !rootRef.current.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!insights?.access) return null;
  const { access, overview } = insights;

  const unlockOverview = async () => {
    setUnlocking(true);
    try {
      const response = await api.unlockVideoOverview(channelId, videoId);
      onChange(response.data);
    } catch (error: any) {
      if (error.response?.status === 403 && error.response.data?.access) {
        onChange(error.response.data);
      }
    } finally {
      setUnlocking(false);
    }
  };

  const item = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 8 },
    show: { opacity: 1, y: 0 },
  };

  const body = overview ? (
    <motion.div className="space-y-2" initial="hidden" animate="show" transition={{ staggerChildren: 0.05, delayChildren: 0.1 }}>
      <motion.p variants={item} className="leading-relaxed">
        {overview.summary}
      </motion.p>
      {overview.difficulty && (
        <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
          <Tag color="purple">{overview.difficulty.cefr || overview.difficulty.jlpt}</Tag>
          {overview.difficulty.reason}
        </motion.p>
      )}
      {overview.key_vocabulary?.map((v) => (
        <motion.div key={v.word} variants={item} className="rounded-lg bg-purple-100/70 dark:bg-purple-900/40 px-2.5 py-1.5">
          <span className="font-semibold text-purple-800 dark:text-purple-200">{v.word}</span>
          <span className="ml-1.5">{v.meaning}</span>
        </motion.div>
      ))}
      {!!overview.listening_tips?.length && (
        <motion.div variants={item}>
          <p className="font-medium text-purple-700 dark:text-purple-300">{t("aiListeningTips")}</p>
          <ul className="list-disc pl-5 space-y-1">
            {overview.listening_tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </motion.div>
      )}
    </motion.div>
  ) : access.overview.allowed ? (
    insights.status === "generating" && (
      <p className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
        <LoadingOutlined className="text-purple-500" />
        {t("aiGenerating")}
      </p>
    )
  ) : (
    <div className="space-y-3">
      <p className="leading-relaxed text-gray-600 dark:text-gray-400">
        {access.overview.used < access.overview.limit
          ? t("aiOverviewTrialHint", { limit: access.overview.limit })
          : t("aiOverviewTrialUsed", { limit: access.overview.limit })}
      </p>
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <QuotaDots used={access.overview.used} limit={access.overview.limit} />
          {t("aiTrialLeft", {
            left: Math.max(0, access.overview.limit - access.overview.used),
            limit: access.overview.limit,
          })}
        </span>
        {access.overview.used < access.overview.limit ? (
          <Button
            type="primary"
            size="small"
            icon={<LockOutlined />}
            loading={unlocking}
            onClick={unlockOverview}
            className="!bg-purple-600 hover:!bg-purple-500 !border-0 !shadow-md !shadow-purple-500/30"
          >
            {t("aiUnlockThisOverview")}
          </Button>
        ) : (
          <UpgradeLink />
        )}
      </div>
      {access.overview.used < access.overview.limit && (
        <p className="flex items-center justify-between gap-2 pt-2 border-t border-purple-100 dark:border-purple-800/60 text-xs text-gray-500 dark:text-gray-400">
          {t("aiUnlimitedWithPlan")}
          <UpgradeLink label={t("upgradeShort")} />
        </p>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className={className}>
      <motion.button
        data-insights
        onClick={() => setOpen(!open)}
        onMouseEnter={() => setOpen(true)}
        whileHover={reduceMotion ? undefined : { scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        animate={{ opacity: open ? 0 : 1, scale: open ? 0.9 : 1 }}
        transition={POPOVER_SPRING}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium text-purple-700 dark:text-purple-200 bg-white/85 dark:bg-gray-900/75 backdrop-blur-md border border-purple-200 dark:border-purple-700 shadow-lg shadow-purple-500/20"
        style={{ pointerEvents: open ? "none" : "auto" }}
      >
        <RobotOutlined />
        {t("aiInsights")}
        {!access.full && (
          <span className="text-[10px] px-1.5 rounded-full bg-purple-100 dark:bg-purple-800/70">{t("aiTrial")}</span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.6, y: reduceMotion ? 0 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.6, y: reduceMotion ? 0 : -6 }}
            transition={POPOVER_SPRING}
            style={{ transformOrigin: "top left" }}
            className={`absolute top-0 left-0 w-[min(380px,calc(100vw-2rem))] ${AI_CARD_CLASS}`}
          >
            <AiGlow />
            <div className="relative">
              <div className="flex items-center justify-between px-3 pt-3">
                <span className="font-semibold text-purple-700 dark:text-purple-300">
                  <RobotOutlined className="mr-1" />
                  {t("aiOverview")}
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
              <div className="px-3 py-3 max-h-[min(60vh,420px)] overflow-y-auto custom-scrollbar">{body}</div>
              {/* Saved on the account; the insights reload in the new language */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-purple-100 dark:border-purple-800/60 text-xs text-gray-500 dark:text-gray-400">
                {t("explanationLanguage")}
                <ExplanationLanguageDropdown
                  value={explanationLanguage}
                  onChange={(value) =>
                    saveExplanationLanguage(value).catch(() => message.error(t("updateUserFailed")))
                  }
                  triggerClassName="glass-btn !h-7 !px-2.5 !py-0 !text-xs !rounded-lg gap-2"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default InsightsPanel;
