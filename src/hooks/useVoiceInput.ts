import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import config from "@/config";
import { JWT_ACCESS_TOKEN_KEY } from "@/utils/const";
import { Microphone, startMicrophone } from "@/utils/microphone";

export interface VoiceInputQuota {
  used: number;
  limit: number;
  canProceed: boolean;
  period: "day" | "month";
}

const CONNECT_TIMEOUT_MS = 15000;
const FINAL_TIMEOUT_MS = 8000;
// Audio kept while connecting: 30 s of 100 ms chunks
const MAX_PENDING_CHUNKS = 300;

// One press of the mic: socket is set once the server is listening, stopped once it was committed
interface Utterance {
  socket: WebSocket | null;
  stopped: boolean;
}

export type VoiceInputStatus = "idle" | "connecting" | "recording" | "finishing";

interface Options {
  // Language of the sentence being dictated (en, ja, zh, ko)
  language: string;
  // Live transcript while speaking (final = false), then the finished one (final = true, always
  // called once per committed utterance, possibly with "")
  onText: (text: string, final: boolean) => void;
  onError: (message: string) => void;
}

// Voice input for dictation over the /ds/shadowing websocket (see dictation-studio-service/src/shadowing/server.py).
// The websocket stays open between utterances so the next one starts without the connection delay.
export function useVoiceInput({ language, onText, onError }: Options) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<VoiceInputStatus>("idle");
  const [quota, setQuota] = useState<VoiceInputQuota | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const micRef = useRef<Microphone | null>(null);
  // Set by cancel(): the transcript of the abandoned utterance must not fill the next sentence's input
  const discardRef = useRef(false);
  // The connection being set up, shared by warm() and start() so they don't open two sessions
  const connectingRef = useRef<Promise<WebSocket> | null>(null);
  const finishTimerRef = useRef<number>();
  const utteranceRef = useRef<Utterance | null>(null);
  // The latest live text, used if the final transcript never comes
  const lastTextRef = useRef("");
  const callbacks = useRef({ onText, onError });
  callbacks.current = { onText, onError };

  const stopMicrophone = () => {
    micRef.current?.stop();
    micRef.current = null;
  };

  useEffect(
    () => () => {
      stopMicrophone();
      window.clearTimeout(finishTimerRef.current);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
    },
    []
  );

  const fail = (text: string) => {
    utteranceRef.current = null;
    window.clearTimeout(finishTimerRef.current);
    stopMicrophone();
    setStatus("idle");
    callbacks.current.onError(text);
  };

  const connect = (): Promise<WebSocket> => {
    const open = socketRef.current;
    if (open && open.readyState === WebSocket.OPEN) return Promise.resolve(open);
    if (!connectingRef.current) {
      connectingRef.current = openSocket().finally(() => {
        connectingRef.current = null;
      });
    }
    return connectingRef.current;
  };

  const openSocket = async (): Promise<WebSocket> => {
    // Any API call refreshes an access token that is about to expire
    await api.getAiAccess();
    const token = localStorage.getItem(JWT_ACCESS_TOKEN_KEY);
    if (!token) throw new Error(t("voiceInputLoginRequired"));
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(config.SHADOWING_WS_URL);
      socket.binaryType = "arraybuffer";
      let ready = false;
      // The server retries a slow speech recognition handshake for about 11 s; don't spin forever
      const timer = window.setTimeout(() => {
        if (ready) return;
        socket.close();
        reject(new Error(t("voiceInputUnavailable")));
      }, CONNECT_TIMEOUT_MS);
      socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token, language }));
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "ready") {
          ready = true;
          window.clearTimeout(timer);
          setQuota(message.quota);
          socketRef.current = socket;
          resolve(socket);
        } else if (message.type === "partial") {
          lastTextRef.current = message.text;
          if (!discardRef.current) callbacks.current.onText(message.text, false);
        } else if (message.type === "final") {
          if (message.quota) setQuota(message.quota);
          window.clearTimeout(finishTimerRef.current);
          if (!utteranceRef.current) return; // already settled by the timeout
          utteranceRef.current = null;
          if (!discardRef.current) callbacks.current.onText(message.text || lastTextRef.current, true);
          discardRef.current = false;
          setStatus("idle");
        } else if (message.type === "error") {
          if (message.quota) setQuota(message.quota);
          const text =
            message.code === "quota"
              ? t("voiceInputQuotaUsed")
              : message.code === "busy"
              ? t("voiceInputBusy")
              : t("voiceInputUnavailable");
          if (ready) fail(text);
          else reject(new Error(text));
        }
      };
      socket.onerror = () => !ready && reject(new Error(t("voiceInputUnavailable")));
      socket.onclose = () => {
        window.clearTimeout(timer);
        if (socketRef.current !== socket) {
          if (!ready) reject(new Error(t("voiceInputUnavailable")));
          return;
        }
        socketRef.current = null;
        if (utteranceRef.current) fail(t("voiceInputUnavailable"));
        if (!ready) reject(new Error(t("voiceInputUnavailable")));
      };
    });
  };

  // Open the connection ahead of time (e.g. when the pointer reaches the mic button)
  const warm = useCallback(() => {
    connect().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  // Don't wait forever for a final transcript that isn't coming: settle for the live text
  const awaitFinal = () => {
    window.clearTimeout(finishTimerRef.current);
    finishTimerRef.current = window.setTimeout(() => {
      utteranceRef.current = null;
      if (!discardRef.current) callbacks.current.onText(lastTextRef.current, true);
      discardRef.current = false;
      setStatus("idle");
    }, FINAL_TIMEOUT_MS);
  };

  const commit = (socket: WebSocket) => {
    socket.send(JSON.stringify({ type: "commit" }));
    awaitFinal();
  };

  const start = useCallback(async () => {
    if (status !== "idle") return;
    discardRef.current = false;
    lastTextRef.current = "";
    const utterance: Utterance = { socket: null, stopped: false };
    utteranceRef.current = utterance;
    setStatus("connecting");
    // The microphone starts at once and keeps what the user says until the connection is ready
    const pending: ArrayBuffer[] = [];
    try {
      const mic = await startMicrophone((pcm) => {
        if (utterance.socket) {
          if (utterance.socket.readyState === WebSocket.OPEN) utterance.socket.send(pcm);
        } else if (pending.length < MAX_PENDING_CHUNKS) {
          pending.push(pcm);
        }
      });
      if (utteranceRef.current !== utterance) return mic.stop();
      micRef.current = mic;
      setStatus("recording");
      const socket = await connect();
      if (utteranceRef.current !== utterance) return; // cancelled while connecting
      socket.send(JSON.stringify({ type: "start" }));
      pending.forEach((pcm) => socket.send(pcm));
      utterance.socket = socket;
      if (utterance.stopped) commit(socket);
    } catch (e: any) {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      fail(e?.name === "NotAllowedError" ? t("voiceInputMicDenied") : e?.message || t("voiceInputUnavailable"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, language]);

  // Finish the utterance: the final transcript arrives through onText(text, true). If the
  // connection is still being set up, the audio so far is committed once it is ready.
  const stop = useCallback(() => {
    const utterance = utteranceRef.current;
    if (!utterance || utterance.stopped || !micRef.current) return;
    utterance.stopped = true;
    stopMicrophone();
    setStatus("finishing");
    if (utterance.socket) commit(utterance.socket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Abandon the utterance (e.g. the user moved to another sentence): its transcript is dropped
  const cancel = useCallback(() => {
    const utterance = utteranceRef.current;
    if (!utterance) return;
    stopMicrophone();
    if (utterance.socket && !utterance.stopped) {
      // The server is already listening: commit and drop the result
      utterance.stopped = true;
      discardRef.current = true;
      setStatus("finishing");
      commit(utterance.socket);
    } else if (!utterance.socket) {
      utteranceRef.current = null;
      setStatus("idle");
    } else {
      discardRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { status, quota, warm, start, stop, cancel };
}
