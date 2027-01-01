import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Spin } from "antd";
import { CheckCircleFilled, LockOutlined, ReloadOutlined, RobotOutlined } from "@ant-design/icons";
import { motion, useReducedMotion } from "framer-motion";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { api } from "@/api/api";
import { setChannelName, setVideoName } from "@/redux/navigationSlice";
import { fallbackThumbnail, thumbnailUrl, WIDE_THUMBNAIL } from "@/utils/image";
import { AiQuota, DictationSummary, RecommendedVideo, VideoRecommendations } from "@/utils/type";
import { CoachHistory } from "./CoachPractice";
import { answerId, focusRows, priorities, reportData } from "@/utils/coach";
import { causeKey, causeTipKey } from "@/utils/differenceCauses";
import type { TranscriptItem } from "@/utils/type";
import { type DictationAnalysis, tipKey } from "@/utils/weakPoints";
import { AI_CARD_CLASS, AiGlow, QuotaDots, UpgradeLink } from "./InsightsPanel";
import { DifficultyMeter } from "./VideoCard";
import ReportGuide from "@/components/profile/ReportGuide";
import AiNotice from "@/components/AiNotice";
import { formatTimestamp } from "@/utils/util";

interface Props {
  open: boolean;
  onClose: () => void;
  channelId: string;
  videoId: string;
  analysis: DictationAnalysis;
  rows: TranscriptItem[];
  transcriptVersion?: string;
  language?: string;
  level?: number;
  onReplay: (index:number) => void;
  onPractice: (indexes:number[]) => void;
  onDrill: (skill:string) => void;
  report?: React.ReactNode;
}

const MAX_REVIEW_SHOWN = 5;
const MAX_CAUSES = 3;
const MAX_CAUSE_PRACTICE = 5;

const GROUPS = [
  { key: "easier", label: "recommendEasier", tone: "text-emerald-600 dark:text-emerald-400" },
  { key: "same", label: "recommendSame", tone: "text-blue-600 dark:text-blue-400" },
  { key: "harder", label: "recommendHarder", tone: "text-orange-600 dark:text-orange-400" },
  { key: "similar", label: "recommendSimilar", tone: "text-blue-600 dark:text-blue-400" },
] as const;

const Stat: React.FC<{ value: React.ReactNode; label: string; tone?: string }> = ({ value, label, tone }) => (
  <div className="flex-1 text-center">
    <div className={`text-2xl font-bold ${tone ?? "text-gray-800 dark:text-gray-100"}`}>{value}</div>
    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</div>
  </div>
);

const accuracyTone = (accuracy: number) =>
  accuracy >= 90
    ? "text-green-600 dark:text-green-400"
    : accuracy >= 75
    ? "text-yellow-600 dark:text-yellow-400"
    : "text-red-600 dark:text-red-400";

// What a dictation showed: accuracy, weak points (free), an AI-written review (AI pack, with a small
// trial) and videos to try next at an easier, the same and a harder level
const DictationSummaryModal: React.FC<Props> = ({
  open, onClose, channelId, videoId, analysis, rows, transcriptVersion, language, level, onPractice, onReplay, onDrill, report,
}) => {
  const { t } = useTranslation();
  const explanationLanguage = useExplanationLanguage();
  const reduceMotion = useReducedMotion();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [quota, setQuota] = useState<AiQuota | null>(null);
  const [summary, setSummary] = useState<DictationSummary | null>(null);
  const [summaryState, setSummaryState] = useState<"idle" | "loading" | "failed" | "blocked">("idle");
  const [recommendations, setRecommendations] = useState<VideoRecommendations | null>(null);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);

  const [expanded, setExpanded] = useState(false);
  const focused = useMemo(() => focusRows(analysis), [analysis]);
  const primary = priorities(analysis)[0]?.[0];
  const attemptKey = useMemo(
    () => JSON.stringify([channelId, videoId, transcriptVersion, explanationLanguage, rows.map(row => row.userInput)]),
    [channelId, videoId, transcriptVersion, explanationLanguage, rows]
  );
  const summaryKeyRef = useRef<string | null>(null);
  const requestSeq = useRef(0);
  const fullAccess = quota?.period === "month";
  const insufficient = analysis.answered < 2 || !focused.length;
  const generate = useCallback(async (automatic = false) => {
    const current = ++requestSeq.current;
    setSummaryState("loading");
    try {
      const fingerprint = await answerId(rows);
      if (current !== requestSeq.current) return;
      let response = await api.getDictationSummary(channelId, videoId, {
        ...reportData(analysis,rows,transcriptVersion), answerId:fingerprint, automatic, background: true,
      });
      for (let poll = 0; response.data.pending && poll < 90; poll++) {
        await new Promise(resolve => setTimeout(resolve, poll < 8 ? 1500 : 3500));
        if (current !== requestSeq.current) return;
        response = await api.getCoachReport(response.data.pending);
      }
      if (current !== requestSeq.current) return;
      if (response.data.pending) throw new Error("Report timeout");
      setQuota(response.data.quota);
      if (response.data.summary) {
        summaryKeyRef.current = attemptKey;
        setSummary(response.data);
      }
      setSummaryState("idle");
    } catch (error: unknown) {
      if (current !== requestSeq.current) return;
      const failure = (error as {response?:{status?:number;data?:{quota?:AiQuota}}}).response;
      if (failure?.status === 403 && failure.data?.quota) setQuota(failure.data.quota);
      setSummaryState(failure?.status === 403 ? "idle" : failure?.status === 422 ? "blocked" : "failed");
    }
  }, [rows, channelId, videoId, analysis, transcriptVersion, attemptKey]);

  useEffect(() => {
    if (!open) return;
    setExpanded(false);
    if (summaryKeyRef.current !== attemptKey) setSummary(null);
    if (insufficient || summaryKeyRef.current === attemptKey) return;
    // A trial user's automatic request is a lookup only. The server enforces that distinction.
    const timer = setTimeout(() => void generate(true), 80);
    const sequence = requestSeq;
    return () => { clearTimeout(timer); sequence.current++; };
  }, [open, attemptKey, generate, insufficient]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingRecommendations(true);
    api
      .getVideoRecommendations(channelId, videoId, primary)
      .then((response) => !cancelled && setRecommendations(response.data))
      .catch(() => !cancelled && setRecommendations(null))
      .finally(() => !cancelled && setLoadingRecommendations(false));
    return () => {
      cancelled = true;
    };
  }, [open, channelId, videoId, primary]);

  const openVideo = (video: RecommendedVideo) => {
    dispatch(setChannelName(video.channel_name));
    dispatch(setVideoName(video.title));
    onClose();
    navigate(`/dictation/video/${video.channel_id}/${video.video_id}`);
  };

  const item = { hidden: { opacity: 0, y: reduceMotion ? 0 : 8 }, show: { opacity: 1, y: 0 } };
  const groups = GROUPS.filter((group) => recommendations?.groups[group.key] !== undefined);

  const aiSection = () => {
    if (insufficient) return <p>{t(!analysis.answered ? "summaryNothingAnswered" : !focused.length ? "coachExact" : "coachFew")}</p>;
    if (summary && summaryKeyRef.current === attemptKey) {
      return (
        <motion.div className="space-y-2.5" initial="hidden" animate="show" transition={{ staggerChildren: 0.06 }}>
          <motion.p variants={item} className="leading-relaxed text-gray-700 dark:text-gray-200">
            {summary.summary}
          </motion.p>
          {summary.coaching?.map(note => (
            <button key={note.index} type="button" onClick={() => onReplay(note.index)}
              className="w-full rounded-lg text-left bg-indigo-500/10 hover:bg-indigo-500/20 p-2.5">
              <span className="font-medium text-indigo-700 dark:text-indigo-300">▶ {t("aiSentenceNumber", {number:note.index+1})} · </span>
              {note.note}
            </button>
          ))}
          {summary.tips.length > 0 && (
            <motion.div variants={item}>
              <div className="text-xs font-medium text-purple-700 dark:text-purple-300 mb-1">{t("aiSummaryTips")}</div>
              <ul className="space-y-1">
                {summary.tips.map((tip) => (
                  <li key={tip} className="flex gap-2 text-gray-700 dark:text-gray-300">
                    <span className="text-purple-500">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
          {summary.encouragement && (
            <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
              ✨ {summary.encouragement}
            </motion.p>
          )}
          <motion.div variants={item}>
            <AiNotice />
          </motion.div>
          {!fullAccess && quota && (
            <motion.p
              variants={item}
              className="flex items-center justify-between gap-2 pt-2 border-t border-purple-100 dark:border-purple-800/60 text-xs text-gray-500 dark:text-gray-400"
            >
              <span className="inline-flex items-center gap-2">
                <QuotaDots used={quota.used} limit={quota.limit} />
                {t("aiSummaryTrialLeft", { left: Math.max(0, quota.limit - quota.used), limit: quota.limit })}
              </span>
              <UpgradeLink label={t("upgradeShort")} />
            </motion.p>
          )}
        </motion.div>
      );
    }
    if (summaryState === "loading") {
      return (
        <div className="flex items-center gap-2 py-2 text-gray-600 dark:text-gray-300">
          <Spin size="small" />
          {t("aiSummaryGenerating")}
        </div>
      );
    }
    if (summaryState === "blocked") return <p className="leading-relaxed">{t("aiContentBlocked")}</p>;
    if (analysis.answered === 0) {
      return <p className="text-gray-500 dark:text-gray-400">{t("summaryNothingAnswered")}</p>;
    }
    if (quota && !quota.canProceed) {
      return (
        <div className="space-y-3">
          <p className="leading-relaxed text-gray-600 dark:text-gray-400">
            <LockOutlined className="mr-1.5 text-purple-500" />
            {fullAccess
              ? t("aiSummaryQuotaUsed", { limit: quota.limit, date: formatTimestamp(quota.resetsAt, "date") })
              : t("aiSummaryTrialUsed", { limit: quota.limit })}
          </p>
          {!fullAccess && (
            <div className="flex items-center justify-between gap-3">
              <QuotaDots used={quota.used} limit={quota.limit} />
              <UpgradeLink />
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="space-y-2">
        {summaryState === "failed" && <p className="text-rose-600 dark:text-rose-400">{t("aiSummaryFailed")}</p>}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => void generate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium text-white bg-gradient-to-r from-purple-500 to-indigo-500 shadow-sm shadow-purple-500/30 hover:brightness-110 active:scale-95 transition"
          >
            {summaryState === "failed" ? <ReloadOutlined /> : <RobotOutlined />}
            {summaryState === "failed" ? t("aiSummaryRetry") : t("aiSummaryGenerate")}
          </button>
          {quota && !fullAccess && (
            <span className="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
              <QuotaDots used={quota.used} limit={quota.limit} />
              {t("aiSummaryTrialLeft", { left: Math.max(0, quota.limit - quota.used), limit: quota.limit })}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={720}
      centered
      title={
        <span className="flex items-center gap-2">
          <CheckCircleFilled className="text-green-500" />
          {t("dictationSummaryTitle")}
        </span>
      }
      styles={{ body: { maxHeight: "min(72vh, 760px)", overflowY: "auto", paddingRight: 4 } }}
      className="dictation-summary-modal"
    >
      <div className="space-y-5 pt-1">
        {/* Numbers */}
        <div className="glass rounded-2xl py-3 flex">
          <Stat value={`${analysis.accuracy}%`} label={t("summaryAccuracy")} tone={accuracyTone(analysis.accuracy)} />
          <Stat value={analysis.answered} label={t("summaryAnswered")} />
          <Stat value={analysis.wrong.length} label={t("summaryWrong")} />
        </div>
        {report}

        <div className="flex items-center gap-2 flex-wrap">
          {!!focused.length && <button type="button" className="glass-btn glass-btn-accent !text-xs"
            onClick={() => onPractice(focused.slice(0,3).map(sentence => sentence.index))}>
            {t("coachStart", {count:Math.min(focused.length,3)})}
          </button>}
          <CoachHistory language={language} level={level} />
          <ReportGuide className="glass-btn !px-3 !py-1.5 !text-xs" />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("coachNoDebit")}</p>
        {/* Observable differences, without inferring how the learner heard a word. */}
        {analysis.causes.length > 0 && (
          <section className="glass rounded-xl px-3 py-2.5 text-sm">
            <h3 className="font-semibold text-gray-800 dark:text-gray-100">{t("reportDiagnosis")}</h3>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
              {[
                analysis.leftOut > 0 && t("sentenceDiagnosisMissedCount", { count: analysis.leftOut }),
                analysis.writtenWrong > 0 && t("sentenceDiagnosisWrongCount", { count: analysis.writtenWrong }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {analysis.unfinished > 0 && (
              <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
                {t("summaryUnfinished", { count: analysis.unfinished })}
                {analysis.finishedAccuracy !== null && ` ${t("summaryFinished", { score: analysis.finishedAccuracy })}`}
              </p>
            )}
            <ul className="mt-1 divide-y divide-gray-200/70 dark:divide-white/10">
              {analysis.causes.slice(0, MAX_CAUSES).map(({ key, indexes }) => (
                <li key={key} className="flex items-center justify-between gap-3 py-2 last:pb-0">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-800 dark:text-gray-100">
                      {t(causeKey(key, language))}
                      <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">
                        {t("summaryCauseCount", { count: indexes.length })}
                      </span>
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">{t(causeTipKey(key, language))}</p>
                  </div>
                  {key !== "spelling" && (
                    <button type="button" onClick={() => onPractice(indexes.slice(0, MAX_CAUSE_PRACTICE))}
                      className="flex-shrink-0 text-xs text-indigo-700 hover:underline dark:text-indigo-300">
                      {t("sentencePractice")} →
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* AI review: AI pack */}
        <section className={`${AI_CARD_CLASS} !shadow-lg`}>
          <AiGlow />
          <div className="relative p-4">
            <div className="font-semibold text-purple-700 dark:text-purple-300 mb-2">
              <RobotOutlined className="mr-1" />
              {t("aiSummaryTitle")}
            </div>
            {aiSection()}
          </div>
        </section>

        {/* Weak points: free for everyone */}
        <section>
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-2">{t("weakPointsTitle")}</h3>
          {analysis.weakPoints.length === 0 ? (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {analysis.answered === 0
                ? t("summaryNothingAnswered")
                : analysis.wrong.length > 0
                ? t("weakPointsUncategorized")
                : t("weakPointsNone")}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {[...analysis.weakPoints].sort((a,b) => Number(b.key===primary) - Number(a.key===primary)).map((point) => (
                <div key={point.key} className="glass rounded-xl px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-800 dark:text-gray-100">
                      {t(`weakPoint_${point.key}`)}
                    </span>
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">×{point.count}</span>
                  </div>
                  {analysis.skills[point.key] && <p className="text-sm font-medium">
                    {t("coachRatio", analysis.skills[point.key])}
                  </p>}
                  {point.key !== "fastSentences" && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {[
                        point.missed > 0 && t("sentenceDiagnosisMissedCount", { count: point.missed }),
                        point.count - point.missed > 0 &&
                          t("sentenceDiagnosisWrongCount", { count: point.count - point.missed }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">{t(tipKey(point.key, language))}</p>
                  {fullAccess && <button type="button" onClick={() => onDrill(point.key)}
                    className="text-xs text-indigo-700 dark:text-indigo-300 hover:underline mt-1.5">
                    {t("coachFocus", {skill:t("weakPoint_"+point.key)})} →
                  </button>}
                  {point.examples.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {point.examples.map((example) => (
                        <span
                          key={example}
                          className="px-1.5 py-0.5 rounded-md text-xs bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
                        >
                          {example}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {analysis.wrong.length > 0 && (
            <details className="mt-3 group">
              <summary className="cursor-pointer text-xs text-gray-500 dark:text-gray-400 select-none">
                {t("reviewSentences", { count: analysis.wrong.length })}
              </summary>
              <ul className="mt-2 space-y-2">
                {focused.slice(0, expanded ? focused.length : MAX_REVIEW_SHOWN).map((sentence) => (
                  <li key={sentence.index} className="text-sm pl-2.5 border-l-2 border-rose-300 dark:border-rose-700">
                    <div className="flex flex-wrap items-center gap-3 text-xs mb-1">
                      <button type="button" className="text-indigo-700 dark:text-indigo-300"
                        onClick={() => onReplay(sentence.index)}>▶ {t("aiSentenceNumber", {number:sentence.index+1})}</button>
                      {sentence.impact && <span className="text-amber-700 dark:text-amber-300">{t("coachPriority")}</span>}
                      <button type="button" className="underline" onClick={() => onPractice([sentence.index])}>{t("sentencePractice")}</button>
                    </div>
                    <p className="text-gray-800 dark:text-gray-100">{sentence.correct}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t("summaryYouTyped")}: {sentence.typed}
                    </p>
                  </li>
                ))}
              </ul>
              {!expanded && focused.length > MAX_REVIEW_SHOWN &&
                <button type="button" className="mt-3 text-sm underline" onClick={() => setExpanded(true)}>
                  {t("coachShow",{count:focused.length-MAX_REVIEW_SHOWN})}
                </button>}
            </details>
          )}
        </section>

        {/* What to dictate next */}
        <section>
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100 mb-1">{t("recommendTitle")}</h3>
          {recommendations?.level === null && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{t("recommendUngradedNote")}</p>
          )}
          {loadingRecommendations ? (
            <div className="flex justify-center py-6">
              <Spin />
            </div>
          ) : groups.length === 0 || groups.every((group) => !recommendations!.groups[group.key]!.length) ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("recommendNone")}</p>
          ) : (
            <div className="space-y-3 mt-2">
              {groups.map((group) => {
                const videos = recommendations!.groups[group.key]!;
                return (
                  <div key={group.key}>
                    <div className={`text-xs font-semibold mb-1.5 ${group.tone}`}>{t(group.label)}</div>
                    {videos.length === 0 ? (
                      <p className="text-xs text-gray-400 dark:text-gray-500">{t("recommendNoneAtLevel")}</p>
                    ) : (
                      <div className="flex gap-3 overflow-x-auto pb-1 custom-scrollbar">
                        {videos.map((video) => (
                          <button
                            key={`${video.channel_id}:${video.video_id}`}
                            type="button"
                            onClick={() => openVideo(video)}
                            className="glass-card group flex-shrink-0 w-44 rounded-xl overflow-hidden text-left"
                          >
                            <div className="relative aspect-video bg-gray-200 dark:bg-gray-800">
                              <img
                                src={thumbnailUrl(video.video_id, WIDE_THUMBNAIL)}
                                alt=""
                                loading="lazy"
                                className="absolute inset-0 w-full h-full object-cover"
                                onError={fallbackThumbnail(video.video_id, WIDE_THUMBNAIL, (event) => (event.currentTarget.src = "/404.jpg"))}
                              />
                              {video.progress > 0 && (
                                <div className="absolute bottom-0 left-0 h-1 bg-blue-500" style={{ width: `${video.progress}%` }} />
                              )}
                            </div>
                            <div className="p-2">
                              <p className="text-xs font-medium text-gray-800 dark:text-gray-100 line-clamp-2 min-h-[2rem]">
                                {video.title}
                              </p>
                              {video.focus && <span className="text-xs text-indigo-700 dark:text-indigo-300">
                                {t("coachMatched", {skill:t("weakPoint_"+video.focus)})}
                              </span>}
                              <div className="flex items-center justify-between gap-1 mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                                <span className="truncate">{video.channel_name}</span>
                                {video.difficulty?.level && <DifficultyMeter level={video.difficulty.level} />}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
};

export default DictationSummaryModal;
