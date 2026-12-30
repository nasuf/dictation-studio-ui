import React, { useEffect } from "react";
import { Modal, Spin } from "antd";
import { CheckCircleFilled, ReloadOutlined, RobotOutlined } from "@ant-design/icons";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { SemanticSession } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";
import { AI_CARD_CLASS, AiGlow, QuotaDots, UpgradeLink } from "./InsightsPanel";
import { CoachHistory } from "./CoachPractice";
import { SEMANTIC_DIMENSIONS } from "./SemanticSentence";
import AiNotice from "@/components/AiNotice";

interface Props {
  open: boolean;
  onClose: () => void;
  session: SemanticSession;
  onRequest: () => void;
  onReplay: (index:number) => void;
  onPractice: (indexes: number[]) => void;
  report?: React.ReactNode;
}

const Stat: React.FC<{ value: React.ReactNode; label: string; tone?: string }> = ({ value, label, tone }) => (
  <div className="flex-1 text-center">
    <div className={`text-2xl font-bold ${tone ?? "text-gray-800 dark:text-gray-100"}`}>{value}</div>
    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{label}</div>
  </div>
);

const scoreTone = (score: number) =>
  score >= 90
    ? "text-green-600 dark:text-green-400"
    : score >= 60
    ? "text-yellow-600 dark:text-yellow-400"
    : "text-red-600 dark:text-red-400";

const List: React.FC<{ title: string; items: string[]; mark: string; tone: string }> = ({ title, items, mark, tone }) =>
  items.length ? (
    <div>
      <div className={`text-xs font-medium mb-1 ${tone}`}>{title}</div>
      <ul className="space-y-1">
        {items.map((text) => (
          <li key={text} className="flex gap-2 text-gray-700 dark:text-gray-300">
            <span className={tone}>{mark}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

// The end of a semantic dictation: the average meaning score and the three grades across the retold
// sentences, then the AI's overall review of what the learner understands and what they lose. The
// review is asked for when the modal opens for the first time. Later, and on the free plan always, it is up to the
// learner: each one uses an AI summary.
const SemanticSummaryModal: React.FC<Props> = ({ open, onClose, session, onRequest, onReplay, onPractice, report }) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const scored = session.answers.filter((a) => a.result);
  const summary = session.summary;
  const review = scored.filter(a => a.result!.score < 100)
    .sort((a,b) => a.result!.accuracy - b.result!.accuracy || a.result!.score - b.result!.score)
    .slice(0,3);
  const stale = !summary || summary.scored !== scored.length || session.answers.some((a) => !a.result);
  const generating = summary?.status === "generating";
  const { summaryQuota } = session;
  const member = summaryQuota.period === "month";
  const average = (pick: (r: NonNullable<(typeof scored)[number]["result"]>) => number) =>
    scored.length ? scored.reduce((sum, a) => sum + pick(a.result!), 0) / scored.length : 0;
  const score = Math.round(average((r) => r.score));

  useEffect(() => {
    if (open && member && !summary && summaryQuota.canProceed && session.answers.length >= session.summaryFrom) onRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const item = { hidden: { opacity: 0, y: reduceMotion ? 0 : 8 }, show: { opacity: 1, y: 0 } };
  const content = summary?.content;

  const allowance = summaryQuota.canProceed ? !member && (
    <span className="inline-flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
      <QuotaDots used={summaryQuota.used} limit={summaryQuota.limit} />
      {t("aiSummaryTrialLeft", { left: summaryQuota.limit - summaryQuota.used, limit: summaryQuota.limit })}
    </span>
  ) : (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
      {member
        ? t("aiSummaryQuotaUsed", { limit: summaryQuota.limit, date: formatTimestamp(summaryQuota.resetsAt, "date") })
        : t("aiSummaryTrialUsed", { limit: summaryQuota.limit })}
      {!member && <UpgradeLink label={t("upgradeShort")} />}
    </span>
  );

  const aiSection = () => {
    if (generating) {
      return (
        <div className="flex items-center gap-2 py-2 text-gray-600 dark:text-gray-300">
          <Spin size="small" />
          {t("semanticSummaryGenerating")}
        </div>
      );
    }
    if (content) {
      return (
        <motion.div className="space-y-3" initial="hidden" animate="show" transition={{ staggerChildren: 0.06 }}>
          <motion.p variants={item} className="leading-relaxed text-gray-700 dark:text-gray-200">
            {content.summary}
          </motion.p>
          <motion.div variants={item} className="grid gap-3 sm:grid-cols-2">
            <List title={t("semanticStrengths")} items={content.strengths} mark="✓" tone="text-green-600 dark:text-green-400" />
            <List title={t("semanticWeaknesses")} items={content.weaknesses} mark="!" tone="text-orange-600 dark:text-orange-400" />
          </motion.div>
          <motion.div variants={item}>
            <List title={t("aiSummaryTips")} items={content.tips} mark="•" tone="text-purple-600 dark:text-purple-300" />
          </motion.div>
          {content.encouragement && (
            <motion.p variants={item} className="text-gray-600 dark:text-gray-400">
              ✨ {content.encouragement}
            </motion.p>
          )}
          {summary?.status === "failed" || stale ? (
            <div className="flex flex-wrap items-center gap-3">
              {summaryQuota.canProceed && (
                <button type="button" onClick={onRequest} className="glass-btn !px-3 !py-1 !text-xs gap-1.5">
                  <ReloadOutlined />
                  {t("semanticSummaryUpdate")}
                </button>
              )}
              {allowance}
            </div>
          ) : null}
        </motion.div>
      );
    }
    if (summary?.status === "failed") {
      return (
        <div className="flex items-center justify-between gap-3">
          <span className="text-gray-600 dark:text-gray-300">{t("aiSummaryFailed")}</span>
          <button type="button" onClick={onRequest} className="glass-btn !px-3 !py-1 !text-xs gap-1.5">
            <ReloadOutlined />
            {t("aiSummaryRetry")}
          </button>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-3">
        {summaryQuota.canProceed && (
          <button type="button" onClick={onRequest} className="glass-btn glass-btn-accent !px-3 !py-1.5 !text-xs gap-1.5">
            <RobotOutlined />
            {t("semanticSummaryGenerate")}
          </button>
        )}
        {allowance}
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={680}
      centered
      title={
        <span className="flex items-center gap-2">
          <CheckCircleFilled className="text-green-500" />
          {t("semanticSummaryTitle")}
        </span>
      }
      styles={{ body: { maxHeight: "min(72vh, 760px)", overflowY: "auto", paddingRight: 4 } }}
    >
      <div className="space-y-5 pt-1">
        <div className="glass rounded-2xl py-3 flex">
          <Stat value={scored.length ? score : "–"} label={t("semanticAverageScore")} tone={scoreTone(score)} />
          <Stat value={`${session.answers.length}/${session.total}`} label={t("semanticRetold")} />
        </div>
        {report}
        {scored.length > 0 && (
          <div className="glass rounded-2xl px-4 py-3 space-y-2">
            {SEMANTIC_DIMENSIONS.map((key) => {
              const value = average((r) => r[key]);
              return (
                <div key={key} className="flex items-center gap-3 text-sm">
                  <span className="w-20 shrink-0 text-gray-600 dark:text-gray-300">{t(`semanticDimension_${key}`)}</span>
                  <div className="glass-progress relative flex-1 h-2 rounded-full overflow-hidden">
                    <div className="glass-progress-fill glass-progress-completion" style={{ width: `${(value / 3) * 100}%` }} />
                  </div>
                  <span className="w-10 text-right tabular-nums text-gray-700 dark:text-gray-200">{value.toFixed(1)}</span>
                </div>
              );
            })}
            <p className="text-xs text-gray-500 dark:text-gray-400">{t("semanticDimensionsHint")}</p>
          </div>
        )}
        <div className="space-y-2">
          {review.map(a => <button key={a.index} type="button" onClick={() => onReplay(a.index)}
            className="block text-left w-full px-3 py-2 text-sm rounded-lg bg-indigo-500/5 hover:bg-indigo-500/10">
            <span className="text-indigo-700 dark:text-indigo-300">▶ {t("aiSentenceNumber",{number:a.index+1})} · </span>
            {a.result?.feedback}
          </button>)}
          <div className="flex flex-wrap gap-2">
            {!!review.length && <button type="button" className="glass-btn glass-btn-accent !text-xs"
              onClick={() => onPractice(review.map(a=>a.index))}>{t("coachStart",{count:review.length})}</button>}
            <CoachHistory />
          </div>
        </div>
        <div className={`${AI_CARD_CLASS} p-4`}>
          <AiGlow />
          <div className="relative space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-purple-700 dark:text-purple-300">
              <RobotOutlined />
              {t("aiSummaryTitle")}
            </div>
            {aiSection()}
            {(content || scored.length > 0) && <AiNotice />}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default SemanticSummaryModal;
