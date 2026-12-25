import StudyGuide from "./StudyGuide";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Tag, message } from "antd";
import { CloseOutlined, CrownOutlined, LoadingOutlined, LockOutlined, RobotOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useExplanationLanguage, useSaveExplanationLanguage } from "@/hooks/useExplanationLanguage";
import ExplanationLanguageDropdown from "@/components/ExplanationLanguageDropdown";
import { api } from "@/api/api";
import { popoverPlace, type PopoverPlace } from "@/utils/popoverPlace";
import { VideoInsights } from "@/utils/type";

interface InsightsPanelProps {
  channelId: string;
  videoId: string;
  insights: VideoInsights | null;
  answered?: number[];
  onGenerate?: () => void;
  onPlaySentence?: (index: number) => void;
  onChange: (insights: VideoInsights) => void;
  // The video player, which the overview never covers (YouTube doesn't allow anything over it)
  playerRef: React.RefObject<HTMLElement>;
  floating?: boolean;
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

// A button for the video overview, which opens beside or below the player.
const InsightsPanel: React.FC<InsightsPanelProps> = ({
  channelId,
  videoId,
  insights,
  onChange,
  answered = [],
  onGenerate,
  onPlaySentence,
  playerRef,
  floating = false,
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const explanationLanguage = useExplanationLanguage();
  const saveExplanationLanguage = useSaveExplanationLanguage();
  const [unlocking, setUnlocking] = useState(false);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<PopoverPlace | null>(null);

  useEffect(() => setOpen(false), [channelId, videoId, floating]);

  const locate = useCallback(() => {
    if (!buttonRef.current) return;
    const next = popoverPlace(
      buttonRef.current.getBoundingClientRect(),
      playerRef.current?.getBoundingClientRect() ?? null,
      { width: window.innerWidth, height: window.innerHeight },
      floating
    );
    setPlace((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
  }, [playerRef, floating]);
  useLayoutEffect(() => {
    if (!open) return;
    // The player moves without a resize too: the sidebar folds, a floating player is dragged
    let frame = 0;
    const follow = () => {
      locate();
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [open, locate]);

  // Clicking anywhere else or pressing Escape closes the popover
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      // The language menu renders outside the popover, at the end of the page
      if (target.closest?.(".rail-dropdown")) return;
      if (!popoverRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const trial = insights?.access?.overview;
  const exhausted = !!trial && !trial.allowed && trial.used >= trial.limit;
  const waiting = insights?.status === "idle" || insights?.status === "generating";
  useEffect(() => {
    if (open && waiting && !exhausted) onGenerate?.();
  }, [open, waiting, exhausted, onGenerate]);

  if (!insights) return null;
  const { access, overview } = insights;

  const unlockOverview = async () => {
    setUnlocking(true);
    try {
      const response = await api.unlockVideoOverview(channelId, videoId);
      if (response.data?.access) onChange(response.data);
      else message.error(t("guideError"));
    } catch (error) {
      const response = (error as { response?: { status: number; data: VideoInsights } }).response;
      if (response?.status === 403 && response.data?.access) {
        onChange(response.data);
      } else {
        message.error(t("guideError"));
      }
    } finally {
      setUnlocking(false);
    }
  };

  const body = waiting && !exhausted && !overview ? (
    <p role="status" className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
      <LoadingOutlined className="text-purple-500" />
      {t("guideGenerating")}
    </p>
  ) : insights.status === "failed" || !access ? (
    <div role="alert" className="space-y-2">
      <p>{t("guideError")}</p>
      <Button size="small" onClick={onGenerate}>{t("guideRetry")}</Button>
    </div>
  ) : overview ? (
    <StudyGuide
      key={JSON.stringify([channelId, videoId, insights.transcriptVersion, explanationLanguage])}
      overview={overview}
      answered={answered}
      onPlay={onPlaySentence && ((index) => {
        setOpen(false);
        onPlaySentence(index);
      })}
    />
  ) : (
    <div className="space-y-3">
      <p className="leading-relaxed text-gray-600 dark:text-gray-400">
        {access.overview.used < access.overview.limit
          ? t("guideTrial", { limit: access.overview.limit })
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
    <>
      <motion.button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        whileTap={{ scale: 0.95 }}
        className={`flex-shrink-0 inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-semibold border transition-colors ${
          open
            ? "text-white bg-purple-600 border-purple-600"
            : "text-purple-700 bg-purple-50 border-purple-200 hover:bg-purple-100 hover:border-purple-300 dark:text-purple-200 dark:bg-purple-900/40 dark:border-purple-700 dark:hover:bg-purple-900/70"
        }`}
      >
        <RobotOutlined />
        {t("aiInsights")}
        {access && !access.full && (
          <span className={`px-1.5 rounded-full text-[10px] ${open ? "bg-white/25" : "bg-purple-100 dark:bg-purple-800/70"}`}>
            {t("aiTrial")}
          </span>
        )}
      </motion.button>

      {createPortal(
        <AnimatePresence>
          {open && place && (
            <motion.div
              key="overview"
              ref={popoverRef}
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.92, y: reduceMotion ? 0 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.92, y: reduceMotion ? 0 : -6 }}
              transition={POPOVER_SPRING}
              style={{ position: "fixed", ...place, transformOrigin: "top left" }}
              className={`z-[1000] flex flex-col ${AI_CARD_CLASS}`}
            >
              <AiGlow />
              <div className="relative flex flex-col min-h-0">
                <div className="flex-shrink-0 flex items-center justify-between px-3 pt-3">
                  <span className="font-semibold text-purple-700 dark:text-purple-300">
                    <RobotOutlined className="mr-1" />
                    {t("aiOverview")}
                    {access && !access.full && (
                      <Tag color="purple" className="ml-2">
                        {t("aiTrial")}
                      </Tag>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={t("sentenceClose")}
                    onClick={() => setOpen(false)}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-gray-500 hover:text-purple-700 hover:bg-purple-100 dark:text-gray-400 dark:hover:text-purple-200 dark:hover:bg-purple-900/60 transition-colors"
                  >
                    <CloseOutlined />
                  </button>
                </div>
                <div className="flex-1 min-h-0 px-3 py-3 overflow-y-auto custom-scrollbar">{body}</div>
                {/* Saved on the account; the insights reload in the new language */}
                <div className="flex-shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-t border-purple-100 dark:border-purple-800/60 text-xs text-gray-500 dark:text-gray-400">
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
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};

export default InsightsPanel;
