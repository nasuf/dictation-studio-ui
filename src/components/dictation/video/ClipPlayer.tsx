import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import YouTube, { type YouTubePlayer } from "react-youtube";
import { VideoPlaybackController } from "@/utils/videoPlaybackUtils";
import type { TranscriptItem } from "@/utils/type";

const opts = { width: "100%", height: "100%", playerVars: { controls: 0, disablekb: 1, cc_load_policy: 0, playsinline: 1, rel: 0 } } as const;

export default function ClipPlayer({ videoId, item, onListen }: {
  videoId: string;
  item: TranscriptItem;
  onListen?: (speed: number) => void;
}) {
  const { t } = useTranslation();
  const controller = useRef<VideoPlaybackController | null>(null);
  const active = useRef(true);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(false);
  const hideCaptions = ({ target }: {target: YouTubePlayer}) => {
    try {
      target.unloadModule?.("captions");
      target.setOption?.("captions", "track", {});
    } catch { /* The embed may not expose the captions module. */ }
  };

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      void controller.current?.stop().catch(() => undefined);
      controller.current = null;
    };
  }, []);
  const play = (speed: number) => {
    const player = controller.current;
    if (!player) return;
    setFailure(false);
    player.setPlaybackSpeed(speed);
    onListen?.(speed);
    void player.playSegment(item).catch(() => {
      if (active.current && controller.current === player) setFailure(true);
    });
  };

  return <div className="space-y-2">
    <div className="aspect-video w-full max-w-sm mx-auto rounded-xl overflow-hidden bg-black">
      <YouTube className="w-full h-full" videoId={videoId} opts={opts}
        onReady={(e: {target: YouTubePlayer}) => {
          if (!active.current) return;
          controller.current = new VideoPlaybackController(e.target);
          hideCaptions(e); e.target.addEventListener?.("onApiChange", hideCaptions);
          setReady(true);
        }}
        onError={() => setFailure(true)}
        onPlay={hideCaptions} />
    </div>
    <div className="flex justify-center gap-2 flex-wrap">
      <button type="button" className="glass-btn glass-btn-accent disabled:!opacity-50 disabled:!cursor-not-allowed" disabled={!ready} onClick={() => play(1)}>{t("sentenceReplay")}</button>
      <button type="button" className="glass-btn disabled:!opacity-50 disabled:!cursor-not-allowed" disabled={!ready} onClick={() => play(0.75)}>{t("sentenceReplaySlow")} · 0.75×</button>
    </div>
    {failure && <p className="text-sm text-center text-rose-600" role="alert">{t("coachPlaybackError")}</p>}
  </div>;
}
