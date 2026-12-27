import React from "react";
import { Link } from "react-router-dom";
import { LockOutlined, PlayCircleOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { SkeletonImage } from "./Widget";
import { CARD_THUMBNAIL, fallbackThumbnail, smallAvatar, thumbnailUrl } from "@/utils/image";

// Level 1 (easiest) to 5
export const DIFFICULTY_COLORS = ["#16a34a", "#65a30d", "#ca8a04", "#ea580c", "#dc2626"];

// Five rising bars, the first `level` lit in the level's colour: reads at a glance like a
// signal meter, and the colour carries over from the filter to the card
export const DifficultyMeter: React.FC<{ level: number; size?: "sm" | "md" }> = ({ level, size = "sm" }) => {
  const height = size === "md" ? 12 : 10;
  return (
    <span className="inline-flex items-end gap-[2px]" style={{ height }} aria-hidden>
      {[1, 2, 3, 4, 5].map((bar) => (
        <span
          key={bar}
          className="w-[3px] rounded-full transition-colors duration-300"
          style={{
            height: `${30 + bar * 14}%`,
            backgroundColor: bar <= level ? DIFFICULTY_COLORS[level - 1] : "currentColor",
            opacity: bar <= level ? 1 : 0.25,
          }}
        />
      ))}
    </span>
  );
};

interface VideoCardProps {
  videoId: string;
  videoTitle: string;
  progress: number;
  // Not opened on a Free user's dictation quota yet
  locked?: boolean;
  // Null while unknown (a fresh grid knows nothing yet); then onImageLoad or onImageFail
  isImageLoaded: boolean | null;
  onImageLoad: (videoId: string) => void;
  onImageFail?: (videoId: string) => void;
  onVideoClick?: (videoId: string, videoTitle: string) => void;
  linkPath?: string | undefined;
  showPlayButton?: boolean;
  difficultyLevel?: number;
  // Shown when cards from several channels share one grid
  channelName?: string;
  channelImageUrl?: string;
  // Why the video is suggested. It takes the place of the status, which is "not started" for these anyway
  note?: string;
}

const VideoCard: React.FC<VideoCardProps> = ({
  videoId,
  videoTitle,
  progress,
  locked = false,
  isImageLoaded,
  onImageLoad,
  onImageFail,
  onVideoClick,
  linkPath,
  showPlayButton = true,
  difficultyLevel,
  channelName,
  channelImageUrl,
  note,
}) => {
  const { t } = useTranslation();
  const showProgress = progress > 0;

  const getVideoStatus = (progressValue: number) => {
    if (progressValue >= 100) return "completed";
    if (progressValue > 0) return "in_progress";
    return "not_started";
  };

  const getStatusColor = (progressValue: number) => {
    const status = getVideoStatus(progressValue);
    switch (status) {
      case "completed":
        return "#52c41a"; // green
      case "in_progress":
        return "#1890ff"; // blue
      default:
        return "#9e9e9e"; // gray
    }
  };

  const getStatusText = (progressValue: number) => {
    const status = getVideoStatus(progressValue);
    switch (status) {
      case "completed":
        return t("completed");
      case "in_progress":
        return t("inProgress");
      default:
        return t("notStarted");
    }
  };

  const cardContent = (
    <div className="group block">
      <div className="glass-card relative overflow-hidden rounded-2xl group-hover:border-blue-400/40 dark:group-hover:border-blue-400/30">
        {/* Main video thumbnail container */}
        <div className="relative overflow-hidden" style={{ paddingTop: "56.25%" }}>
          {/* Nothing yet: the browser draws a picture it has cached at once, so only an empty
              spot is a skeleton; a failure is a plain placeholder, not a spinner that never ends */}
          {isImageLoaded == null ? (
            <div className="absolute inset-0 bg-gray-200 dark:bg-gray-800" />
          ) : isImageLoaded ? null : onImageFail ? (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-200 dark:bg-gray-800">
              <PlayCircleOutlined className="text-gray-400 dark:text-gray-500 text-2xl" />
            </div>
          ) : (
            <SkeletonImage active />
          )}
          <img
            alt={videoTitle}
            // hqdefault (480x360) fills a card; mqdefault is only 320x180, blurry at card width
            src={thumbnailUrl(videoId, CARD_THUMBNAIL)}
            onError={fallbackThumbnail(videoId, CARD_THUMBNAIL, () => onImageFail?.(videoId))}
            onLoad={() => onImageLoad(videoId)}
            className={`absolute inset-0 w-full h-full object-cover transition-transform duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07] ${
              isImageLoaded === false ? "opacity-0" : "opacity-100"
            }`}
          />
          
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity duration-300" />
          
          {/* Modern progress bar */}
          {showProgress && (
            <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/20">
              <div
                className="h-full transition-all duration-500 relative overflow-hidden"
                style={{
                  width: `${progress}%`,
                  backgroundColor: getStatusColor(progress),
                }}
              >
                {/* A sheen along the top of the bar, painted once: a pulse here would repaint every
                    card's bar every frame while the grid scrolls, for the same look */}
                <div className="absolute inset-x-0 top-0 h-px bg-white/50" />
              </div>
            </div>
          )}
          
          {/* Enhanced play button; a lock on a video not opened on the quota yet */}
          {showPlayButton && (
            <div className="absolute inset-0 flex items-center justify-center">
              {/* No backdrop blur on the button: it already sits on a dark gradient made for it */}
              <div className="w-12 h-12 md:w-14 md:h-14 bg-white/15 dark:bg-black/25 rounded-full flex items-center justify-center border border-white/30 shadow-lg transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:bg-white/25 dark:group-hover:bg-black/35">
                {locked ? (
                  <LockOutlined className="text-white text-lg md:text-xl drop-shadow-lg" title={t("videoLockedTip")} />
                ) : (
                  <PlayCircleOutlined className="text-white text-xl md:text-2xl drop-shadow-lg" />
                )}
              </div>
            </div>
          )}
          
          {difficultyLevel && (
            <div className="absolute top-3 left-3">
              <div
                className="inline-flex items-center gap-1.5 h-6 pl-2 pr-2.5 rounded-full bg-black/45 border border-white/15 text-white text-[11px] font-semibold shadow-lg"
                title={t("difficultyHint")}
              >
                <DifficultyMeter level={difficultyLevel} />
                {t("difficultyLevel", { level: difficultyLevel })}
              </div>
            </div>
          )}

          {/* Modern progress percentage badge */}
          {showProgress && (
            <div className="absolute top-3 right-3">
              <div className="inline-flex items-center px-2.5 py-1.5 rounded-full bg-white/10 dark:bg-black/20 border border-white/20 dark:border-white/10 shadow-lg">
                <div
                  className="w-2 h-2 rounded-full mr-2 group-hover:animate-pulse"
                  style={{ backgroundColor: getStatusColor(progress) }}
                />
                <span className="text-white text-xs font-semibold">
                  {Math.round(progress)}%
                </span>
              </div>
            </div>
          )}
          
          {/* Hover effect overlay */}
          <div className="absolute inset-0 bg-blue-500/10 dark:bg-blue-400/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        </div>
        
        {/* Content section with fixed height */}
        <div className={`relative p-3 sm:p-4 ${channelName ? "h-[7.5rem]" : "h-24"}`}>
          {channelName && (
            <div className="flex items-center gap-1.5 mb-1.5 min-w-0">
              {channelImageUrl && (
                <img src={smallAvatar(channelImageUrl)} alt="" className="w-4 h-4 rounded-full object-cover flex-shrink-0" />
              )}
              <span className="truncate text-[11px] md:text-xs text-gray-500 dark:text-gray-400">{channelName}</span>
            </div>
          )}
          {/* Title with fixed height for exactly 2 lines */}
          <div className="h-10 mb-1">
            <h3 className="text-xs md:text-sm font-semibold text-gray-900 dark:text-white line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors duration-300 leading-5">
              {videoTitle}
            </h3>
          </div>
          
          {/* Status indicator fixed at bottom-left */}
          <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-4 flex items-center justify-between">
            {note ? (
              <span className="min-w-0 truncate text-[10px] md:text-xs font-medium text-indigo-700 dark:text-indigo-300">{note}</span>
            ) : <div className="flex items-center space-x-2">
              <div
                className="w-2 h-2 rounded-full group-hover:animate-pulse shadow-lg"
                style={{
                  backgroundColor: getStatusColor(progress),
                  boxShadow: `0 0 4px ${getStatusColor(progress)}40`
                }}
              />
              <span
                className="text-[10px] md:text-xs font-medium transition-colors duration-300"
                style={{ color: getStatusColor(progress) }}
              >
                {getStatusText(progress)}
              </span>
            </div>}
            
            {/* Action indicator */}
            <div className="opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
              <div className="w-5 h-5 rounded-full bg-blue-500 dark:bg-blue-400 flex items-center justify-center shadow-lg">
                <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (linkPath) {
    return (
      <Link
        to={linkPath}
        onClick={() => onVideoClick?.(videoId, videoTitle)}
        className="block"
      >
        {cardContent}
      </Link>
    );
  }

  return cardContent;
};

export default VideoCard;