import { useEffect, useRef, useState } from "react";
import { Modal, Spin, message } from "antd";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import type { RootState } from "@/redux/store";
import { useOpenReports } from "@/hooks/useOpenReports";
import { REPORTS_PATH } from "@/utils/reportBadge";
import { api } from "@/api/api";
import { coachEvent, type Clip } from "@/utils/coach";
import type { ReportMode } from "@/utils/listeningTypes";
import { isRetelling } from "@/utils/semanticReview";
import SemanticReview from "./SemanticReview";
import { gradeAnswer } from "@/utils/grading";
import { diagnoseSentence, tipKey } from "@/utils/weakPoints";
import ListeningProfile from "@/components/profile/ListeningProfile";
import ClipPlayer from "./ClipPlayer";

export type Practice =
  | { minutes: number; skill?: string; language?: string; level?: number }
  | { clips: Clip[]; reportId?: number; day?: number; view?: ReportMode };

export function CoachPractice({ plan, onClose, onComplete }: {
  plan: Practice;
  onClose: () => void;
  onComplete?: () => void;
}) {
  const { t } = useTranslation();
  const [clips, setClips] = useState<Clip[] | null>("clips" in plan ? plan.clips : null);
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [graded, setGraded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const done = useRef(false);
  const eventRef = useRef<ReturnType<typeof coachEvent>>();
  const heard = useRef<{ plays: number; rate: number }>();
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const [retold, setRetold] = useState({ score: 0, total: 0 });
  useEffect(() => {
    if ("clips" in plan) return;
    let live = true;
    setFailure(false);
    api.getDrills(plan.minutes, plan.skill, plan.language, plan.level)
      .then(r => { if (live) setClips(r.data.items); })
      .catch(() => { if (live) setFailure(true); });
    return () => { live = false; };
  }, [plan, retry]);

  const clip = clips?.[index];
  const semantic = clip && isRetelling(clip, "clips" in plan ? plan.view : undefined);
  const attempt = clip && !semantic && { ...clip, userInput: text.trim() };
  const diagnosis = graded && attempt ? diagnoseSentence(attempt) : null;
  const next = (score?: number) => {
    if (syncing || done.current) return;
    const accepted = semantic ? score !== undefined : graded;
    if (onComplete && !accepted) return;
    if (semantic && score !== undefined) {
      setRetold((prev) => ({ score: prev.score + score, total: prev.total + 1 }));
    }
    eventRef.current = undefined;
    heard.current = undefined;
    if (clips && index + 1 === clips.length && accepted) {
      done.current = true;
      onComplete?.();
    }
    setText(""); setGraded(false); setIndex(i => i + 1);
  };
  const check = async () => {
    if (!clip || !attempt || !text.trim() || graded || syncing) return;
    const event = eventRef.current ?? coachEvent(clip.index, attempt, !clip.fresh, heard.current);
    eventRef.current = event;
    if (onComplete) setSyncing(true);
    const saved = api.recordPractice(clip.channelId, clip.videoId, clip.transcriptVersion, [event])
      .then(() => true)
      .catch(() => { message.warning(t("coachUnsaved")); return false; });
    // A plan day only counts after every required answer has reached the server.
    if (onComplete) {
      const synced = await saved;
      setSyncing(false);
      if (!synced) return;
    }
    setTally(prev => ({total: prev.total + 1, right: prev.right + Number(event.score === 100)}));
    setGraded(true);
  };
  return <Modal open title={t("coachDrill")} footer={null} onCancel={onClose} width={590} centered
    styles={{body: {maxHeight: "78vh", overflowY: "auto"}}}>
    {failure ? <div role="alert">{t("coachFailed")} <button className="glass-btn" onClick={() => setRetry(n => n+1)}>{t("aiSummaryRetry")}</button></div>
      : !clips ? <Spin /> : !clips.length ? <p>{t("coachEmpty")}</p> : !clip ?
      <div className="space-y-4 text-center py-6">
        {!tally.total && !retold.total && <p>{t("reviewAllSkipped")}</p>}
        {tally.total > 0 && <p>{t("coachPracticeDone", tally)}</p>}
        {retold.total > 0 && (
          <p>{t("reviewDone", { count: retold.total, score: Math.round(retold.score / retold.total) })}</p>
        )}
        <button className="glass-btn glass-btn-accent" onClick={onClose}>{t("coachFinish")}</button>
      </div> :
      <section className="space-y-3">
        <div className="flex gap-2 items-center text-sm">
          <span className="font-semibold text-indigo-600 dark:text-indigo-300">{index+1}/{clips.length}</span>
          <span className="shrink-0">{t(semantic ? "reviewRetell" : clip.fresh ? "coachNew" : "coachAgain")}</span>
          <span className="truncate text-gray-500 dark:text-gray-400">{clip.title}</span>
        </div>
        <ClipPlayer key={index} videoId={clip.videoId} item={clip} onListen={(speed) => {
          heard.current = { plays: (heard.current?.plays ?? 0) + 1, rate: Math.min(heard.current?.rate ?? speed, speed) };
        }}/>
        {semantic ? (
          <SemanticReview key={`retell-${index}`} clip={clip} reportId={"clips" in plan ? plan.reportId : undefined}
            last={index+1 === clips.length} onNext={next} onSkip={onComplete ? undefined : () => next()} />
        ) : (
        <>
        {graded && diagnosis ? <div className="rounded-xl bg-indigo-500/5 p-3 space-y-2 text-sm" aria-live="polite">
          <div className="flex items-center justify-between"><span>{t("sentenceOriginal")}</span>
            <strong>{diagnosis.score}%</strong></div>
          <div className="flex gap-x-1.5 flex-wrap text-base">
            {gradeAnswer(text,clip.transcript,clip.language).transcriptResult.map((w,i) =>
              <span key={i} className={w.isCorrect ? "" : "font-semibold underline decoration-amber-500 decoration-2"}>{w.word}</span>)}
          </div>
          <p className="break-words">{t("summaryYouTyped")} · {text}</p>
          {diagnosis.words.some(w => w.impact) && <p className="font-medium text-amber-700 dark:text-amber-300">{t("coachPriority")}</p>}
          {diagnosis.words.find(w => w.key) &&
            <p>{t(tipKey(diagnosis.words.find(w => w.key)!.key!, clip.language))}</p>}
        </div> : <textarea autoFocus key={index} className="w-full p-3 text-base rounded-xl border dark:border-slate-600 dark:bg-slate-800"
          rows={2} maxLength={1000} value={text} disabled={syncing} onChange={e => {eventRef.current = undefined; setText(e.target.value);}} placeholder={t("inputPlaceHolder")}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.shiftKey) {e.preventDefault(); check();}
          }} />}
        <div className="flex justify-end items-center flex-wrap gap-2">
          {!graded && !onComplete && <button onClick={() => next()} className="glass-btn">{t("coachSkip")}</button>}
          <button className="glass-btn glass-btn-accent disabled:!opacity-50 disabled:!cursor-not-allowed" disabled={syncing || (!graded && !text.trim())} onClick={graded ? () => next() : check}>
            {t(!graded ? "coachCheck" : index+1 === clips.length ? "coachFinish" : "coachNext")}
          </button>
        </div>
        </>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("coachSession")}</p>
      </section>}
  </Modal>;
}

export function CoachHistory({language, level, onOpen}: {language?: string; level?:number; onOpen?:()=>void}) {
  const { t } = useTranslation();
  const openReports = useOpenReports();
  const reportsPage = useLocation().pathname.replace(/\/$/, "") === REPORTS_PATH;
  const account = useSelector((state: RootState) =>
    state.user.authStatus === "authenticated" ? state.user.userInfo?.email : undefined);
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<Practice>();
  const [revision, refresh] = useState(0);
  const focus = useRef<HTMLDivElement>(null);
  if (!account) return (
    <button type="button" onClick={openReports} className="glass-btn !px-3 !py-1.5 !text-xs">
      {t("listeningReports")}
    </button>
  );
  return <>
    <button type="button" onClick={() => {onOpen?.(); setOpen(true);}}
      className="glass-btn !px-3 !py-1.5 !text-xs text-indigo-700 dark:text-indigo-300">{t("coachHistory")}</button>
    {open && <Modal open onCancel={() => setOpen(false)} footer={null} title={t("coachHistory")} width={740}
      centered styles={{body: {maxHeight: "76vh", overflowY: "auto"}}}>
      <div ref={focus} tabIndex={-1} className="outline-none">
      {!reportsPage && (
        <button type="button" onClick={openReports}
          className="mb-3 flex w-full items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/75 px-4 py-3 text-left text-sm font-semibold text-indigo-800 transition-colors hover:border-indigo-400 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
          {t("openListeningReports")} <span aria-hidden="true">→</span>
        </button>
      )}
      <ListeningProfile key={account} language={language} level={level} refresh={revision}
        onPractice={(minutes, skill, lang, selectedLevel) => setPlan({minutes, skill, language:lang, level:selectedLevel})}/>
      </div>
    </Modal>}
    {plan && <CoachPractice plan={plan} onClose={() => {setPlan(undefined); refresh(r => r+1); requestAnimationFrame(() => focus.current?.focus({preventScroll:true}));}}/>}
  </>;
}
