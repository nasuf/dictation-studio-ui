import React, { useEffect, useRef, useState } from "react";
import { Popover, Switch, Tooltip } from "antd";
import { AudioOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { ShortcutKeys } from "@/utils/type";
import { AUTO_SILENCE_MS, VoiceInputQuota, VoiceInputStatus } from "@/hooks/useVoiceInput";
import { keyCodeToDisplayName } from "@/utils/shortcutKeys";
import { QuotaDots, UpgradeLink } from "./InsightsPanel";
import MicDevicePicker from "./MicDevicePicker";

const AUTO_INTRO_KEY = "voiceInputAutoIntroSeen";
const MAX_ANSWER_S = 30;

interface VoiceState {
  status: VoiceInputStatus;
  // Auto mode is listening but the user hasn't started speaking
  waiting: boolean;
  slow: boolean;
  startedAt: number | null;
  quota: VoiceInputQuota | null;
  // The live transcript replaces the text box while recording
  live: boolean;
  getAnalyser: () => AnalyserNode | null;
  getSilenceMs: () => number;
}

interface Props {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onCompositionStart: () => void;
  onCompositionEnd: () => void;
  showScrollbar: boolean;
  shortcuts: ShortcutKeys;
  voice: VoiceState;
  auto: boolean;
  onAutoChange: (on: boolean) => void;
  onMic: () => void;
  // The current sentence has been played through, so it can be answered by voice
  micReady: boolean;
  onCancel: () => void;
  onSubmit: () => void;
  // What the empty box asks for (semantic dictation asks for the meaning, not the words)
  placeholder?: string;
}

const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="px-1.5 py-0.5 rounded border border-gray-300 border-b-2 bg-white text-[11px] font-sans font-medium text-gray-600 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300">
    {children}
  </kbd>
);

// A rolling bar graph of the microphone level, drawn from the analyser on every frame
const Waveform: React.FC<{ getAnalyser: () => AnalyserNode | null; color: string }> = ({ getAnalyser, color }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current!;
    const context = canvas.getContext("2d")!;
    const levels: number[] = [];
    const samples = new Uint8Array(1024);
    let frame = 0;
    let lastPush = 0;
    const BAR = 3;
    const GAP = 2;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }
      if (now - lastPush >= 45) {
        lastPush = now;
        const analyser = getAnalyser();
        let level = 0;
        if (analyser) {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (let i = 0; i < samples.length; i++) sum += (samples[i] - 128) ** 2;
          // Square root so quiet speech still shows
          level = Math.min(1, Math.sqrt(Math.sqrt(sum / samples.length) / 128) * 1.6);
        }
        levels.push(level);
        const max = Math.ceil(width / (BAR + GAP));
        if (levels.length > max) levels.splice(0, levels.length - max);
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.fillStyle = color;
      // Newest on the right
      for (let i = 0; i < levels.length; i++) {
        const x = width - (levels.length - i) * (BAR + GAP);
        const h = Math.max(2, levels[i] * height);
        context.beginPath();
        context.roundRect(x, (height - h) / 2, BAR, h, 1.5);
        context.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [getAnalyser, color]);
  return <canvas ref={canvasRef} className="w-full h-7 block" />;
};

const ThinkingDots: React.FC = () => (
  <span className="inline-flex items-center gap-1">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500 animate-bounce"
        style={{ animationDelay: `${i * 120}ms` }}
      />
    ))}
  </span>
);

const AutoIntro: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="max-w-[280px] text-sm">
      <ol className="space-y-1.5 mb-2">
        {[1, 2, 3].map((step) => (
          <li key={step} className="flex gap-2">
            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-200 text-xs flex items-center justify-center">
              {step}
            </span>
            <span>{t(`voiceInputAutoStep${step}`)}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-gray-500 dark:text-gray-400">· {t("voiceInputAutoNote1")}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">· {t("voiceInputAutoNote2")}</p>
    </div>
  );
};

// The desktop answer card: the text (typed, or the live transcript while speaking) above a bar
// with the microphone, its waveform, the auto-mode switch and submit; shortcuts and the voice
// quota underneath. Every control keeps its place in every state.
const AnswerComposer: React.FC<Props> = ({
  value,
  onChange,
  onCompositionStart,
  onCompositionEnd,
  showScrollbar,
  shortcuts,
  voice,
  auto,
  onAutoChange,
  onMic,
  micReady,
  onCancel,
  onSubmit,
  placeholder,
}) => {
  const { t } = useTranslation();
  const [introOpen, setIntroOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const pauseBarRef = useRef<HTMLSpanElement>(null);

  const recording = voice.status === "recording" && !voice.waiting;
  const active = voice.status !== "idle";
  const quotaUsedUp = voice.quota !== null && !voice.quota.canProceed;
  const quotaLow = voice.quota !== null && voice.quota.limit - voice.quota.used <= voice.quota.limit * 0.2;

  // Elapsed time while speaking
  useEffect(() => {
    if (!voice.startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [voice.startedAt]);
  const elapsed = voice.startedAt ? Math.max(0, Math.floor((now - voice.startedAt) / 1000)) : 0;

  // Auto mode: a bar along Send fills while the user is silent; full means it submits
  useEffect(() => {
    if (!auto || !recording) return;
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const bar = pauseBarRef.current;
      if (!bar) return;
      const progress = Math.min(1, Math.max(0, (voice.getSilenceMs() - 250) / (AUTO_SILENCE_MS - 250)));
      bar.style.transform = `scaleX(${progress})`;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [auto, recording, voice.getSilenceMs]);

  // Esc abandons the recording
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, onCancel]);

  const toggleAuto = (on: boolean) => {
    onAutoChange(on);
    if (on && !localStorage.getItem(AUTO_INTRO_KEY)) {
      localStorage.setItem(AUTO_INTRO_KEY, "1");
      setIntroOpen(true);
    }
  };

  const cardState = recording
    ? "border-red-400 ring-4 ring-red-100 dark:border-red-500/80 dark:ring-red-900/40"
    : voice.waiting
    ? "border-purple-400 ring-4 ring-purple-100 dark:border-purple-500/80 dark:ring-purple-900/40"
    : "border-gray-300 dark:border-gray-600 focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100 dark:focus-within:border-blue-400 dark:focus-within:ring-blue-900/40";

  const statusText = voice.waiting
    ? t("voiceInputWaiting")
    : voice.status === "finishing"
    ? t("voiceInputRecognizing")
    : voice.status === "connecting"
    ? t("voiceInputConnecting")
    : voice.slow
    ? t("voiceInputSlow")
    : null;

  return (
    <div>
      <div className={`glass rounded-2xl transition-all duration-300 ${cardState}`}>
        {voice.live ? (
          <div className="min-h-[72px] max-h-[140px] overflow-y-auto hide-scrollbar px-6 py-3 text-base leading-relaxed text-center break-words">
            {value ? (
              <span className="text-gray-900 dark:text-gray-100">{value}</span>
            ) : (
              <span className="text-gray-400 dark:text-gray-500">
                {voice.waiting ? t("voiceInputWaiting") : t("voiceInputSpeakNow")}
              </span>
            )}
          </div>
        ) : (
          <textarea
            value={value}
            onChange={onChange}
            onCompositionStart={onCompositionStart}
            onCompositionEnd={onCompositionEnd}
            placeholder={placeholder ?? t("inputPlaceHolder")}
            className={`dictation-textarea block w-full min-h-[72px] bg-transparent text-base leading-relaxed text-center px-6 py-3 rounded-t-xl border-0 focus:ring-0 focus:outline-none dark:text-white resize-none whitespace-pre-wrap break-words overflow-auto ${
              showScrollbar ? "" : "hide-scrollbar"
            }`}
          />
        )}

        <div data-guide="voice" className="flex items-center gap-3 px-3 py-2 border-t border-gray-100 dark:border-gray-700">
          <button
            type="button"
            onClick={onMic}
            disabled={
              voice.status === "connecting" || voice.status === "finishing" || (!active && (quotaUsedUp || !micReady))
            }
            title={
              quotaUsedUp && !active
                ? t("voiceInputQuotaUsed")
                : !micReady && !active
                ? t("voiceInputListenFirst")
                : recording || voice.waiting
                ? t("voiceInputStop")
                : t("voiceInputStart")
            }
            className={`relative flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-white transition-colors disabled:cursor-not-allowed ${
              recording
                ? "bg-red-500 hover:bg-red-600"
                : voice.waiting
                ? "bg-purple-500 hover:bg-purple-600"
                : "bg-purple-500 hover:bg-purple-600 disabled:bg-gray-300 dark:disabled:bg-gray-600"
            }`}
          >
            {recording && <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-30" />}
            {recording || voice.waiting ? (
              <span className="relative w-3 h-3 rounded-[3px] bg-white" />
            ) : (
              <AudioOutlined className="relative text-base" />
            )}
          </button>
          {/* Which microphone to record from; changed between answers, not during one */}
          <MicDevicePicker disabled={active} />

          <div className="flex-1 min-w-0 flex items-center gap-3">
            {voice.status === "recording" ? (
              <>
                <div className={`flex-1 min-w-0 ${voice.waiting ? "animate-pulse" : ""}`}>
                  <Waveform getAnalyser={voice.getAnalyser} color={voice.waiting ? "#a855f7" : "#ef4444"} />
                </div>
                {statusText ? (
                  <span className="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">{statusText}</span>
                ) : (
                  <span
                    className={`flex-shrink-0 text-xs tabular-nums ${
                      elapsed >= MAX_ANSWER_S - 5 ? "text-orange-500" : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
                  </span>
                )}
              </>
            ) : voice.status === "finishing" || voice.status === "connecting" ? (
              <span className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                <ThinkingDots />
                {statusText}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-300">
                <Switch size="small" aria-label={t("voiceInputAuto")} checked={auto} onChange={toggleAuto} />
                <span className="cursor-pointer select-none whitespace-nowrap" onClick={() => toggleAuto(!auto)}>
                  {t("voiceInputAuto")}
                </span>
                <Popover
                  open={introOpen}
                  onOpenChange={setIntroOpen}
                  trigger="click"
                  placement="top"
                  title={t("voiceInputAutoWhat")}
                  content={<AutoIntro />}
                >
                  <button
                    type="button"
                    aria-label={t("voiceInputAutoWhat")}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-gray-400 hover:text-purple-600 dark:hover:text-purple-300 transition-colors"
                  >
                    <InfoCircleOutlined />
                  </button>
                </Popover>
              </span>
            )}
          </div>

          {/* What the microphone has left, beside it. Hidden while answering, when the bar
              shows the waveform. */}
          {voice.quota && !active && (
            <span className="flex-shrink-0 flex items-center gap-2">
              <Tooltip
                title={t(voice.quota.period === "day" ? "voiceInputQuotaToday" : "voiceInputQuotaMonth", {
                  used: voice.quota.used,
                  limit: voice.quota.limit,
                })}
              >
                <span
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs tabular-nums transition-colors duration-500 ${
                    quotaUsedUp
                      ? "text-rose-600 bg-rose-500/10 dark:text-rose-300"
                      : quotaLow
                      ? "text-amber-700 bg-amber-500/10 dark:text-amber-300"
                      : "text-gray-500 bg-gray-900/[0.04] dark:text-gray-400 dark:bg-white/[0.06]"
                  }`}
                >
                  <AudioOutlined className="text-[11px]" />
                  <QuotaDots used={voice.quota.used} limit={voice.quota.limit} />
                  {t(voice.quota.period === "day" ? "voiceQuotaShortDay" : "voiceQuotaShortMonth", {
                    used: voice.quota.used,
                    limit: voice.quota.limit,
                  })}
                </span>
              </Tooltip>
              {voice.quota.period === "day" && (quotaLow || quotaUsedUp) && <UpgradeLink label={t("upgradeShort")} />}
            </span>
          )}

          {active && (
            <span className="flex-shrink-0 hidden lg:inline-flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500">
              <Kbd>Esc</Kbd>
              {t("composerCancel")}
            </span>
          )}

          <div className="relative flex-shrink-0">
            <button
              type="button"
              onClick={onSubmit}
              disabled={voice.waiting ? !value.trim() : !active && !value.trim()}
              title={t(active ? "voiceInputSend" : "submitAndNext")}
              className="relative overflow-hidden h-9 px-4 rounded-full flex items-center gap-1.5 text-sm font-medium text-white bg-blue-500 hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-gray-700 dark:disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              {t(active ? "voiceInputSend" : "composerSubmit")}
              {auto && recording && (
                <span
                  ref={pauseBarRef}
                  className="absolute left-0 bottom-0 h-[3px] w-full bg-white/80 origin-left"
                  style={{ transform: "scaleX(0)" }}
                />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mt-2 px-1 text-xs text-gray-500 dark:text-gray-400">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Kbd>{keyCodeToDisplayName(shortcuts.repeat)}</Kbd>
            {t("composerRepeat")}
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>{keyCodeToDisplayName(shortcuts.next)}</Kbd>
            {t("composerSubmit")}
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>{keyCodeToDisplayName(shortcuts.prev)}</Kbd>
            {t("composerPrev")}
          </span>
        </span>
      </div>
    </div>
  );
};

export default AnswerComposer;
