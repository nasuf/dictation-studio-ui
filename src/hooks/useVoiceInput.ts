import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { Microphone, startMicrophone } from "@/utils/microphone";

export interface VoiceInputQuota {
  used: number;
  limit: number;
  canProceed: boolean;
  period: "day" | "month";
}

export type VoiceInputStatus = "idle" | "connecting" | "recording" | "finishing";

const LANGUAGES = ["en", "ja", "zh", "ko", "de", "es", "fr"];
const CONNECT_TIMEOUT_MS = 8000;
// After this long without a connection the user is told the network is slow
const SLOW_CONNECT_MS = 2000;
const FINAL_TIMEOUT_MS = 6000;
const MAX_UTTERANCE_MS = 30000;
// Audio kept while connecting: 30 s of 100 ms chunks
const MAX_PENDING_CHUNKS = 300;
// Auto mode connects (and uses the quota) only once the microphone hears a chunk this loud
const SPEECH_RMS = 600;
// Auto mode: this much silence ends the answer. Shorter cuts sentences at natural pauses.
export const AUTO_SILENCE_MS = 1200;

// One answer, from start() until its final transcript (or cancel)
interface Utterance {
  auto: boolean;
  ws: WebSocket | null;
  ready: boolean;
  connecting: boolean;
  stopped: boolean;
  done: boolean;
  discard: boolean;
  pending: ArrayBuffer[];
  // The microphone picked up something loud enough to be speech. The model turns pure silence
  // into words like "Thank you.", so an answer without speech counts as empty.
  spoke: boolean;
  text: string;
  timers: number[];
}

interface Options {
  // Language of the sentence being dictated (en, ja, zh, ko)
  language: string;
  // The live transcript while speaking (final = false; its end may still be corrected as more
  // audio comes in), then the finished one (final = true, once per answer not cancelled, maybe "")
  onText: (text: string, final: boolean) => void;
  onError: (message: string) => void;
}

const event = (type: string, fields: Record<string, unknown> = {}) =>
  JSON.stringify({ event_id: `evt_${Date.now()}${Math.random().toString(36).slice(2)}`, type, ...fields });

const toBase64 = (buffer: ArrayBuffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x2000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x2000));
  }
  return btoa(binary);
};

const isSpeech = (pcm: ArrayBuffer) => {
  const samples = new Int16Array(pcm);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length) > SPEECH_RMS;
};

// Voice input for dictation. The browser streams the microphone straight to DashScope
// (qwen3-asr-flash-realtime, Beijing) with a short-lived token from POST /ai/voice-token:
// relaying the audio through our US server added seconds of delay.
export function useVoiceInput({ language, onText, onError }: Options) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<VoiceInputStatus>("idle");
  const [quota, setQuota] = useState<VoiceInputQuota | null>(null);
  const [slow, setSlow] = useState(false);
  // The user has started speaking (auto mode waits for it before connecting)
  const [heard, setHeard] = useState(false);
  // When the answer began (for the elapsed time)
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const lastSpeechAtRef = useRef(0);
  const utteranceRef = useRef<Utterance | null>(null);
  const micRef = useRef<Microphone | null>(null);
  const callbacks = useRef({ onText, onError, language });
  callbacks.current = { onText, onError, language };

  // The quota is known before the first answer, so a reload keeps the usage line and its hint
  useEffect(() => {
    let cancelled = false;
    api
      .getVoiceQuota()
      .then(({ data }) => !cancelled && setQuota((current) => current ?? data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const stopMicrophone = () => {
    micRef.current?.stop();
    micRef.current = null;
  };

  // End the answer once: hand over the text unless it was cancelled
  const finish = (u: Utterance, text: string) => {
    if (u.done) return;
    u.done = true;
    u.timers.forEach((timer) => window.clearTimeout(timer));
    u.ws?.close();
    if (utteranceRef.current === u) {
      utteranceRef.current = null;
      stopMicrophone();
      setStatus("idle");
      setSlow(false);
      setHeard(false);
      setStartedAt(null);
    }
    // Drop what the model made up from silence, and bare punctuation
    const answer = u.spoke && /[\p{L}\p{N}]/u.test(text) ? text.trim() : "";
    if (!u.discard) callbacks.current.onText(answer, true);
  };

  const fail = (u: Utterance, message: string) => {
    if (u.done) return;
    u.discard = true;
    finish(u, "");
    callbacks.current.onError(message);
  };

  const commit = (u: Utterance) => {
    u.ws?.send(event("input_audio_buffer.commit"));
    u.timers.push(window.setTimeout(() => finish(u, u.text), FINAL_TIMEOUT_MS));
  };

  const connect = async (u: Utterance) => {
    u.connecting = true;
    setHeard(true);
    setStartedAt(Date.now());
    lastSpeechAtRef.current = Date.now();
    // Auto mode: the 30 s limit counts from the first word, not from when listening began
    if (u.auto) u.timers.push(window.setTimeout(() => stopUtterance(u), MAX_UTTERANCE_MS));
    u.timers.push(window.setTimeout(() => !u.ready && !u.done && setSlow(true), SLOW_CONNECT_MS));
    let credentials: { url: string; token: string; quota: VoiceInputQuota };
    try {
      credentials = (await api.getVoiceToken()).data;
    } catch (error: any) {
      const data = error?.response?.data;
      if (data?.quota) setQuota(data.quota);
      fail(u, error?.response?.status === 403 ? t("voiceInputQuotaUsed") : t("voiceInputUnavailable"));
      return;
    }
    setQuota(credentials.quota);
    if (u.done) return;
    const ws = new WebSocket(`${credentials.url}&api_key=${encodeURIComponent(credentials.token)}`);
    u.ws = ws;
    u.timers.push(window.setTimeout(() => !u.ready && fail(u, t("voiceInputUnavailable")), CONNECT_TIMEOUT_MS));
    ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.type === "session.created") {
        const lang = callbacks.current.language;
        ws.send(
          event("session.update", {
            session: {
              modalities: ["text"],
              input_audio_format: "pcm",
              sample_rate: 16000,
              input_audio_transcription: LANGUAGES.includes(lang) ? { language: lang } : {},
              turn_detection: u.auto
                ? { type: "server_vad", threshold: 0.2, silence_duration_ms: AUTO_SILENCE_MS }
                : null,
            },
          })
        );
      } else if (data.type === "session.updated") {
        u.ready = true;
        setSlow(false);
        u.pending.forEach((pcm) => ws.send(event("input_audio_buffer.append", { audio: toBase64(pcm) })));
        u.pending = [];
        if (u.stopped) commit(u);
      } else if (data.type === "conversation.item.input_audio_transcription.text") {
        // text is settled; stash may still be corrected as more audio comes in
        u.text = `${data.text || ""}${data.stash || ""}`;
        if (!u.discard) callbacks.current.onText(u.text, false);
      } else if (data.type === "conversation.item.input_audio_transcription.completed") {
        finish(u, data.transcript || u.text);
      } else if (data.type === "input_audio_buffer.speech_stopped" && u.auto) {
        // The server committed the answer itself: stop listening while it finishes
        u.stopped = true;
        stopMicrophone();
        setStatus("finishing");
        u.timers.push(window.setTimeout(() => finish(u, u.text), FINAL_TIMEOUT_MS));
      } else if (data.type === "error") {
        fail(u, t("voiceInputUnavailable"));
      }
    };
    ws.onclose = () => {
      if (u.done) return;
      if (u.text) finish(u, u.text);
      else fail(u, t("voiceInputUnavailable"));
    };
  };

  useEffect(
    () => () => {
      const u = utteranceRef.current;
      if (u) {
        u.discard = true;
        finish(u, "");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const stopUtterance = (u: Utterance) => {
    if (u.done || u.stopped) return;
    u.stopped = true;
    stopMicrophone();
    // Nothing was said in auto mode: no connection, nothing counted
    if (!u.connecting) return finish(u, "");
    setStatus("finishing");
    if (u.ready) commit(u);
  };

  // auto: connect once the user starts speaking and finish on a pause; otherwise connect now
  // and finish on stop()
  const start = useCallback(async (auto = false) => {
    if (utteranceRef.current) return;
    const u: Utterance = {
      auto,
      ws: null,
      ready: false,
      connecting: false,
      stopped: false,
      done: false,
      discard: false,
      pending: [],
      spoke: false,
      text: "",
      timers: [],
    };
    utteranceRef.current = u;
    setStatus("connecting");
    if (!auto) connect(u);
    let mic: Microphone;
    try {
      mic = await startMicrophone((pcm) => {
        if (u.done || u.stopped) return;
        const speech = isSpeech(pcm);
        if (speech) {
          u.spoke = true;
          lastSpeechAtRef.current = Date.now();
        }
        if (u.ready) {
          u.ws!.send(event("input_audio_buffer.append", { audio: toBase64(pcm) }));
          return;
        }
        if (u.pending.length < MAX_PENDING_CHUNKS) u.pending.push(pcm);
        if (u.connecting) return;
        // Auto mode waiting for speech: keep 300 ms from before the first word
        if (speech) connect(u);
        else if (u.pending.length > 3) u.pending.shift();
      });
    } catch (e: any) {
      fail(u, e?.name === "NotAllowedError" ? t("voiceInputMicDenied") : t("voiceInputUnavailable"));
      return;
    }
    if (u.done) return mic.stop();
    micRef.current = mic;
    setStatus("recording");
    // Also ends auto mode's wait when nobody speaks
    u.timers.push(window.setTimeout(() => (!u.auto || !u.connecting) && stopUtterance(u), MAX_UTTERANCE_MS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finish the answer: the final transcript arrives through onText(text, true)
  const stop = useCallback(() => {
    if (utteranceRef.current) stopUtterance(utteranceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Abandon the answer (e.g. the user moved to another sentence): its transcript is dropped
  const cancel = useCallback(() => {
    const u = utteranceRef.current;
    if (!u) return;
    u.discard = true;
    finish(u, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The microphone's analyser while recording, for drawing the waveform
  const getAnalyser = useCallback(() => micRef.current?.analyser ?? null, []);
  // How long since the user last made a sound (auto mode submits after AUTO_SILENCE_MS)
  const getSilenceMs = useCallback(
    () => (utteranceRef.current?.connecting ? Date.now() - lastSpeechAtRef.current : 0),
    []
  );

  // slow: still connecting after a couple of seconds
  return { status, quota, slow, heard, startedAt, start, stop, cancel, getAnalyser, getSilenceMs };
}
