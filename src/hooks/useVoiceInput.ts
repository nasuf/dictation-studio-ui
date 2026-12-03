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

export type VoiceInputStatus = "idle" | "connecting" | "recording" | "finishing";

interface Options {
  // Language of the sentence being dictated (en, ja, zh, ko)
  language: string;
  // Live transcript while speaking (final = false), then the finished one (final = true)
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
  const callbacks = useRef({ onText, onError });
  callbacks.current = { onText, onError };

  const stopMicrophone = () => {
    micRef.current?.stop();
    micRef.current = null;
  };

  useEffect(
    () => () => {
      stopMicrophone();
      socketRef.current?.close();
      socketRef.current = null;
    },
    []
  );

  const fail = (text: string) => {
    stopMicrophone();
    setStatus("idle");
    callbacks.current.onError(text);
  };

  const connect = async (): Promise<WebSocket> => {
    const open = socketRef.current;
    if (open && open.readyState === WebSocket.OPEN) return open;
    // Any API call refreshes an access token that is about to expire
    await api.getAiAccess();
    const token = localStorage.getItem(JWT_ACCESS_TOKEN_KEY);
    if (!token) throw new Error(t("voiceInputLoginRequired"));
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(config.SHADOWING_WS_URL);
      socket.binaryType = "arraybuffer";
      let ready = false;
      socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token, language }));
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "ready") {
          ready = true;
          setQuota(message.quota);
          socketRef.current = socket;
          resolve(socket);
        } else if (message.type === "partial") {
          if (!discardRef.current) callbacks.current.onText(message.text, false);
        } else if (message.type === "final") {
          if (message.quota) setQuota(message.quota);
          if (!discardRef.current && message.text) callbacks.current.onText(message.text, true);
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
        if (socketRef.current === socket) socketRef.current = null;
        stopMicrophone();
        setStatus("idle");
        if (!ready) reject(new Error(t("voiceInputUnavailable")));
      };
    });
  };

  const start = useCallback(async () => {
    if (status !== "idle") return;
    discardRef.current = false;
    setStatus("connecting");
    try {
      const socket = await connect();
      micRef.current = await startMicrophone((pcm) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(pcm);
      });
      socket.send(JSON.stringify({ type: "start" }));
      setStatus("recording");
    } catch (e: any) {
      fail(e?.name === "NotAllowedError" ? t("voiceInputMicDenied") : e?.message || t("voiceInputUnavailable"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, language]);

  // Finish the utterance: the final transcript arrives through onText
  const stop = useCallback(() => {
    if (status !== "recording") return;
    stopMicrophone();
    setStatus("finishing");
    socketRef.current?.send(JSON.stringify({ type: "commit" }));
  }, [status]);

  // Abandon the utterance (e.g. the user moved to another sentence)
  const cancel = useCallback(() => {
    if (status !== "recording" && status !== "finishing") return;
    discardRef.current = true;
    stopMicrophone();
    if (status === "recording") socketRef.current?.send(JSON.stringify({ type: "commit" }));
    setStatus("finishing");
  }, [status]);

  return { status, quota, start, stop, cancel };
}
