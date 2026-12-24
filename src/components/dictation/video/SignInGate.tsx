import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { ArrowRightOutlined, LockOutlined } from "@ant-design/icons";
import { api } from "@/api/api";
import { useChannel } from "@/hooks/useChannel";
import { RootState } from "@/redux/store";
import { setIsLoginModalVisible } from "@/redux/userSlice";
import { VISIBILITY_OPTIONS } from "@/utils/const";
import { CARD_THUMBNAIL, fallbackThumbnail, thumbnailUrl } from "@/utils/image";
import { Video } from "@/utils/type";
import ChannelBadge from "./ChannelBadge";
import { DifficultyMeter } from "./VideoCard";

// The channel's videos: from the list the visitor came from, or loaded when the page is opened directly
function useChannelVideos(channelId?: string): Video[] | undefined {
  const cached = useSelector((state: RootState) =>
    channelId ? state.videoCache.channelVideos[channelId]?.videos : undefined
  );
  const [loaded, setLoaded] = useState<{ channelId: string; videos: Video[] } | null>(null);
  const missing = !!channelId && !cached;

  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    api
      .getVideoList(channelId, VISIBILITY_OPTIONS.Public)
      .then((response) => {
        if (!cancelled && Array.isArray(response.data?.videos)) setLoaded({ channelId, videos: response.data.videos });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [missing, channelId]);

  return cached ?? (loaded?.channelId === channelId ? loaded?.videos : undefined);
}

// Shown in place of the dictation page to signed-out visitors: they may browse the video lists,
// but dictating a video needs an account. Says what the video is, for people deciding whether to
// sign in and for search engines, which see this page too
const SignInGate: React.FC = () => {
  const { channelId, videoId } = useParams<{ channelId: string; videoId: string }>();
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const videoName = useSelector((state: RootState) => state.navigation.videoName);
  const channel = useChannel(channelId);
  const video = useChannelVideos(channelId)?.find((v) => v.video_id === videoId);
  const title = video?.title || videoName;
  const { level, wpm } = video?.difficulty ?? {};
  const tags = video?.tags ?? [];
  const chip =
    "inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium bg-black/5 dark:bg-white/10 text-gray-700 dark:text-gray-200";

  return (
    <div className="h-full overflow-y-auto flex p-4">
      <div className="glass glass-card w-full max-w-md m-auto rounded-3xl overflow-hidden">
        {/* Lower in a short window, so the sign-in button stays in view */}
        <div className="relative w-full aspect-video max-h-[30vh] bg-gray-200 dark:bg-gray-800">
          {/* Not the wide size: for videos without it YouTube sends a grey placeholder, which counts as loaded */}
          <img
            src={thumbnailUrl(videoId ?? "", CARD_THUMBNAIL)}
            onError={fallbackThumbnail(videoId ?? "", CARD_THUMBNAIL)}
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
            <span className="w-14 h-14 rounded-full flex items-center justify-center bg-white/20 border border-white/40 backdrop-blur-md text-white text-2xl">
              <LockOutlined />
            </span>
          </div>
        </div>
        <div className="p-6 text-center">
          {title && <h1 className="text-lg font-semibold text-gray-900 dark:text-white line-clamp-3">{title}</h1>}
          {channel && (
            <div className="mt-2 flex items-center justify-center gap-2 text-sm">
              <ChannelBadge channel={channel} size={22} />
              <Link
                to={`/dictation/video/${channel.id}`}
                className="truncate text-gray-600 dark:text-gray-300 hover:text-indigo-600 dark:hover:text-indigo-300"
              >
                {channel.name}
              </Link>
            </div>
          )}
          {(level || wpm || tags.length > 0) && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {level && (
                <span className={chip} title={t("difficultyHint")}>
                  <DifficultyMeter level={level} />
                  {t("difficultyLevel", { level })}
                </span>
              )}
              {wpm && <span className={chip}>{t("speakingSpeed", { rate: wpm })}</span>}
              {tags.map((tag) => (
                <span key={tag} className={chip}>
                  {t(`tag_${tag}`)}
                </span>
              ))}
            </div>
          )}
          <p className="mt-5 text-sm text-gray-500 dark:text-gray-400">{t("signInToDictate")}</p>
          <button
            type="button"
            onClick={() => dispatch(setIsLoginModalVisible(true))}
            className="glass-btn glass-btn-accent mt-4 !h-11 !px-6 gap-2"
          >
            {t("signIn")} / {t("signUp")}
            <ArrowRightOutlined />
          </button>
        </div>
      </div>
    </div>
  );
};

export default SignInGate;
