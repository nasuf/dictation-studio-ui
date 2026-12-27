import { Link } from "react-router-dom";
import { ArrowRightOutlined, VideoCameraOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useChannel } from "@/hooks/useChannel";
import { useChannelVideos } from "@/hooks/useChannelVideos";
import { CARD_THUMBNAIL, fallbackThumbnail, thumbnailUrl } from "@/utils/image";
import { DifficultyMeter } from "./VideoCard";

const SUGGESTIONS = 4;

// An old link to a video that is no longer here: says so, and offers others of the channel
export default function VideoUnavailable({ channelId, signIn }: {
  channelId?: string;
  // For visitors: someone who practised it before may still have it
  signIn?: () => void;
}) {
  const { t } = useTranslation();
  const channel = useChannel(channelId);
  const { videos } = useChannelVideos(channelId);
  const others = (videos ?? []).slice(0, SUGGESTIONS);
  return (
    <div className="custom-scrollbar flex h-full overflow-y-auto p-4">
      <section className="glass glass-card m-auto w-full max-w-lg rounded-3xl p-7 text-center">
        <span aria-hidden className="inline-grid h-12 w-12 place-items-center rounded-2xl bg-indigo-100 text-2xl text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
          <VideoCameraOutlined />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">{t("videoGone")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t(others.length ? "videoGoneOthers" : "videoGoneText", { channel: channel?.name ?? "" })}
        </p>
        {others.length > 0 && (
          <ul className="mt-5 space-y-2 text-left">
            {others.map((video) => (
              <li key={video.video_id}>
                <Link to={`/dictation/video/${channelId}/${video.video_id}`}
                  className="flex items-center gap-3 rounded-xl p-2 text-slate-800 transition-colors hover:bg-black/5 dark:text-slate-100 dark:hover:bg-white/10">
                  <img src={thumbnailUrl(video.video_id, CARD_THUMBNAIL)} onError={fallbackThumbnail(video.video_id, CARD_THUMBNAIL)} alt=""
                    className="aspect-video w-24 flex-shrink-0 rounded-lg object-cover" />
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium">{video.title}</span>
                  {video.difficulty?.level && <DifficultyMeter level={video.difficulty.level} />}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to={others.length ? `/dictation/video/${channelId}` : "/dictation/video"} className="glass-btn glass-btn-accent mt-5 !h-11 !px-6 gap-2">
          {t(others.length ? "videoGoneChannel" : "homeBrowseFirst")} <ArrowRightOutlined />
        </Link>
        {signIn && (
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
            {t("videoGoneSignIn")}{" "}
            <button type="button" onClick={signIn} className="text-indigo-700 hover:underline dark:text-indigo-300">{t("signIn")}</button>
          </p>
        )}
      </section>
    </div>
  );
}
