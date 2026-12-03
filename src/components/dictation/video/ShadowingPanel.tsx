import React, { useEffect, useRef, useState } from "react";
import { Button } from "antd";
import { AudioOutlined, LockOutlined, StopOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import config from "@/config";
import { JWT_ACCESS_TOKEN_KEY } from "@/utils/const";
import { detectLanguage } from "@/utils/languageUtils";
import { Microphone, startMicrophone } from "@/utils/microphone";

interface ShadowingQuota {
  used: number;
  limit: number;
  canProceed: boolean;
  period: "day" | "month";
}

interface ComparedWord {
  word: string;
  isCorrect: boolean;
}

interface ShadowingPanelProps {
  // The sentence to repeat; the panel only shows for revealed sentences
  sentence: string;
  compare: (spoken: string, sentence: string) => {
    transcriptResult: ComparedWord[];
    completionPercentage: number;
  };
  onStart: () => void;
}

type Status = "idle" | "connecting" | "recording" | "finishing";

// Shadowing: the user repeats the sentence, the transcript streams back and is matched word by word
const ShadowingPanel: React.FC<ShadowingPanelProps> = ({ sentence, compare, onStart }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("idle");
  const [spoken, setSpoken] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [quota, setQuota] = useState<ShadowingQuota | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const micRef = useRef<Microphone | null>(null);

  const stopMicrophone = () => {
    micRef.current?.stop();
    micRef.current = null;
  };

  const closeSocket = () => {
    stopMicrophone();
    socketRef.current?.close();
    socketRef.current = null;
  };

  // A new sentence starts over; leaving the page closes the session
  useEffect(() => {
    setSpoken("");
    setScore(null);
    setError(null);
    if (micRef.current) {
      stopMicrophone();
      setStatus("idle");
    }
  }, [sentence]);
  useEffect(() => closeSocket, []);

  const connect = async (): Promise<WebSocket> => {
    const open = socketRef.current;
    if (open && open.readyState === WebSocket.OPEN) return open;
    // Any API call refreshes an access token that is about to expire
    await api.getAiAccess();
    const token = localStorage.getItem(JWT_ACCESS_TOKEN_KEY);
    if (!token) throw new Error(t("shadowingLoginRequired"));
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(config.SHADOWING_WS_URL);
      socket.binaryType = "arraybuffer";
      let ready = false;
      socket.onopen = () =>
        socket.send(JSON.stringify({ type: "auth", token, language: detectLanguage(sentence) }));
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "ready") {
          ready = true;
          setQuota(message.quota);
          socketRef.current = socket;
          resolve(socket);
        } else if (message.type === "partial") {
          setSpoken(message.text);
        } else if (message.type === "final") {
          setSpoken(message.text);
          setScore(message.text ? compare(message.text, sentence).completionPercentage : null);
          setQuota(message.quota);
          setStatus("idle");
        } else if (message.type === "error") {
          if (message.quota) setQuota(message.quota);
          const text = message.code === "quota" ? t("shadowingQuotaUsed") : message.code === "busy" ? t("shadowingBusy") : t("shadowingUnavailable");
          setError(text);
          stopMicrophone();
          setStatus("idle");
          if (!ready) reject(new Error(text));
        }
      };
      socket.onerror = () => !ready && reject(new Error(t("shadowingUnavailable")));
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        stopMicrophone();
        setStatus((current) => (current === "idle" ? current : "idle"));
        if (!ready) reject(new Error(t("shadowingUnavailable")));
      };
    });
  };

  const start = async () => {
    setError(null);
    setSpoken("");
    setScore(null);
    setStatus("connecting");
    onStart();
    try {
      const socket = await connect();
      micRef.current = await startMicrophone((pcm) => {
        if (socket.readyState === WebSocket.OPEN) socket.send(pcm);
      });
      socket.send(JSON.stringify({ type: "start" }));
      setStatus("recording");
    } catch (e: any) {
      stopMicrophone();
      setStatus("idle");
      setError(e?.name === "NotAllowedError" ? t("shadowingMicDenied") : e?.message || t("shadowingUnavailable"));
    }
  };

  const finish = () => {
    stopMicrophone();
    setStatus("finishing");
    socketRef.current?.send(JSON.stringify({ type: "commit" }));
  };

  const words = spoken ? compare(spoken, sentence).transcriptResult : [];
  const quotaUsedUp = quota !== null && !quota.canProceed;

  return (
    <div className="rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-900/20 p-3 text-sm text-gray-800 dark:text-gray-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-sky-700 dark:text-sky-300">
          <AudioOutlined className="mr-1" />
          {t("shadowing")}
        </span>
        {quota && (
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {t(quota.period === "day" ? "shadowingQuotaToday" : "shadowingQuotaMonth", {
              used: quota.used,
              limit: quota.limit,
            })}
          </span>
        )}
      </div>

      {status === "recording" ? (
        <Button danger size="small" icon={<StopOutlined />} onClick={finish}>
          {t("shadowingFinish")}
        </Button>
      ) : (
        <Button
          size="small"
          icon={<AudioOutlined />}
          loading={status === "connecting" || status === "finishing"}
          disabled={quotaUsedUp}
          onClick={start}
        >
          {t("shadowingStart")}
        </Button>
      )}

      {status === "recording" && !spoken && (
        <p className="text-gray-500 dark:text-gray-400">{t("shadowingListening")}</p>
      )}

      {words.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {words.map((word, index) => (
            <span
              key={index}
              className={`${
                word.isCorrect
                  ? "bg-green-200 dark:bg-green-700/50 text-green-800 dark:text-green-200"
                  : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
              } px-1 py-0.5 rounded`}
            >
              {word.word}
            </span>
          ))}
        </div>
      )}
      {spoken && <p className="text-gray-600 dark:text-gray-400">“{spoken}”</p>}
      {score !== null && (
        <p className="font-medium text-sky-700 dark:text-sky-300">
          {t("shadowingScore", { score: Math.round(score) })}
        </p>
      )}

      {error && <p className="text-red-600 dark:text-red-400">{error}</p>}
      {quotaUsedUp && (
        <p className="text-gray-600 dark:text-gray-400">
          <LockOutlined className="mr-1" />
          {t("shadowingQuotaUsed")}{" "}
          <Button type="link" size="small" className="px-0" onClick={() => navigate("/profile/upgrade-plan")}>
            {t("aiUpgrade")}
          </Button>
        </p>
      )}
    </div>
  );
};

export default ShadowingPanel;
