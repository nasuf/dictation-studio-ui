import { useEffect, useRef, useState } from "react";
import { Modal, Spin, message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { coachEvent, type Clip } from "@/utils/coach";
import { gradeAnswer } from "@/utils/grading";
import { diagnoseSentence } from "@/utils/weakPoints";
import ListeningProfile from "@/components/profile/ListeningProfile";
import ClipPlayer from "./ClipPlayer";

export type Practice = { minutes: number; skill?: string; language?: string; level?: number } | { clips: Clip[] };

export function CoachPractice({ plan, onClose }: {plan: Practice; onClose: () => void}) {
  const { t } = useTranslation();
  const [clips, setClips] = useState<Clip[] | null>("clips" in plan ? plan.clips : null);
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [graded, setGraded] = useState(false);
  const [tally, setTally] = useState({ right: 0, total: 0 });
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
  const attempt = clip && { ...clip, userInput: text.trim() };
  const diagnosis = graded && attempt ? diagnoseSentence(attempt) : null;
  const next = () => { setText(""); setGraded(false); setIndex(i => i + 1); };
  const check = () => {
    if (!clip || !attempt || !text.trim() || graded) return;
    const event = coachEvent(clip.index, attempt, !clip.fresh);
    setTally(prev => ({total: prev.total + 1, right: prev.right + Number(event.score === 100)}));
    setGraded(true);
    api.recordPractice(clip.channelId, clip.videoId, clip.transcriptVersion, [event])
      .catch(() => message.warning(t("coachUnsaved")));
  };
  return <Modal open title={t("coachDrill")} footer={null} onCancel={onClose} width={590} centered
    styles={{body: {maxHeight: "78vh", overflowY: "auto"}}}>
    {failure ? <div role="alert">{t("coachFailed")} <button className="glass-btn" onClick={() => setRetry(n => n+1)}>{t("aiSummaryRetry")}</button></div>
      : !clips ? <Spin /> : !clips.length ? <p>{t("coachEmpty")}</p> : !clip ?
      <div className="space-y-4 text-center py-6">
        <p>{t("coachPracticeDone", tally)}</p>
        <button className="glass-btn glass-btn-accent" onClick={onClose}>{t("coachFinish")}</button>
      </div> :
      <section className="space-y-3">
        <div className="flex gap-2 items-center text-sm">
          <span className="font-semibold text-indigo-600 dark:text-indigo-300">{index+1}/{clips.length}</span>
          <span className="shrink-0">{t(clip.fresh ? "coachNew" : "coachAgain")}</span>
          <span className="truncate text-gray-500 dark:text-gray-400">{clip.title}</span>
        </div>
        <ClipPlayer key={index} videoId={clip.videoId} item={clip}/>
        {graded && diagnosis ? <div className="rounded-xl bg-indigo-500/5 p-3 space-y-2 text-sm" aria-live="polite">
          <div className="flex items-center justify-between"><span>{t("sentenceOriginal")}</span>
            <strong>{diagnosis.score}%</strong></div>
          <div className="flex gap-x-1.5 flex-wrap text-base">
            {gradeAnswer(text,clip.transcript).transcriptResult.map((w,i) =>
              <span key={i} className={w.isCorrect ? "" : "font-semibold underline decoration-amber-500 decoration-2"}>{w.word}</span>)}
          </div>
          <p className="break-words">{t("summaryYouTyped")} · {text}</p>
          {diagnosis.words.some(w => w.impact) && <p className="font-medium text-amber-700 dark:text-amber-300">{t("coachPriority")}</p>}
          {diagnosis.words.find(w => w.key) &&
            <p>{t("sentenceTip_" + diagnosis.words.find(w => w.key)?.key)}</p>}
        </div> : <textarea autoFocus key={index} className="w-full p-3 text-base rounded-xl border dark:border-slate-600 dark:bg-slate-800"
          rows={2} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder={t("inputPlaceHolder")}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing && !e.shiftKey) {e.preventDefault(); check();}
          }} />}
        <div className="flex justify-end items-center flex-wrap gap-2">
          {!graded && <button onClick={next} className="glass-btn">{t("coachSkip")}</button>}
          <button className="glass-btn glass-btn-accent disabled:!opacity-50 disabled:!cursor-not-allowed" disabled={!graded && !text.trim()} onClick={graded ? next : check}>
            {t(!graded ? "coachCheck" : index+1 === clips.length ? "coachFinish" : "coachNext")}
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("coachSession")}</p>
      </section>}
  </Modal>;
}

export function CoachHistory({language, level, onOpen}: {language?: string; level?:number; onOpen?:()=>void}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<Practice>();
  const [revision, refresh] = useState(0);
  const focus = useRef<HTMLDivElement>(null);
  return <>
    <button type="button" onClick={() => {onOpen?.(); setOpen(true);}}
      className="glass-btn !px-3 !py-1.5 !text-xs text-indigo-700 dark:text-indigo-300">{t("coachHistory")}</button>
    {open && <Modal open onCancel={() => setOpen(false)} footer={null} title={t("coachHistory")} width={740}
      centered styles={{body: {maxHeight: "76vh", overflowY: "auto"}}}>
      <div ref={focus} tabIndex={-1} className="outline-none">
      <ListeningProfile language={language} level={level} refresh={revision}
        onPractice={(minutes, skill, lang, selectedLevel) => setPlan({minutes, skill, language:lang, level:selectedLevel})}/>
      </div>
    </Modal>}
    {plan && <CoachPractice plan={plan} onClose={() => {setPlan(undefined); refresh(r => r+1); requestAnimationFrame(() => focus.current?.focus({preventScroll:true}));}}/>}
  </>;
}
