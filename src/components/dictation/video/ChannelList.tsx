import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Channel } from "@/utils/type";
import {
  ChannelGrid,
  ScrollableContainer,
} from "@/components/dictation/video/Widget";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import AllVideos from "./AllVideos";
import { setChannelName } from "@/redux/navigationSlice";
import { useTranslation } from "react-i18next";
import { Empty } from "antd";
import { byLanguage } from "@/utils/learningLanguage";

interface ChannelListProps {
  channels: Channel[];
  isLoading: boolean;
}

const ChannelList: React.FC<ChannelListProps> = ({
  channels,
  isLoading,
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const selectedLanguage = useSelector((state: RootState) => state.navigation.selectedLanguage);
  // Channels, or every channel's videos in one list; kept in the URL so Back returns to it
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get("view") === "videos" ? "videos" : "channels";


  // Language tag color mapping - all blue
  const getLanguageColor = () => {
    return "#1890ff"; // Blue color for all languages
  };

  // Language display name mapping
  const getLanguageDisplay = (language: string) => {
    const displayMap: { [key: string]: string } = {
      english: "EN",
      chinese: "中文",
      japanese: "日本語",
      korean: "한국어",
    };
    return displayMap[language.toLowerCase()] || language.toUpperCase();
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 md:h-20 md:w-20 border-2 border-blue-500/20 border-t-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* The tabs stay put while the list below scrolls. Both reach 20px left of the content edge from md
          up and pad that back, so they line up with Go Back and a selected pill's glow isn't clipped */}
      <div className="shrink-0 px-5 pt-2 md:-ml-5 max-[360px]:px-0.5 max-[360px]:pt-1">
        <div className="glass-segmented mb-2">
          {(["channels", "videos"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSearchParams(option === "videos" ? { view: "videos" } : {}, { replace: true })}
              className="glass-segmented-item"
              data-active={view === option}
            >
              {view === option && (
                <motion.span
                  layoutId="channel-list-view"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="glass-segmented-pill"
                />
              )}
              <span className="relative">{t(option === "channels" ? "viewChannels" : "viewAllVideos")}</span>
            </button>
          ))}
        </div>
      </div>
      {view === "videos" ? (
        <AllVideos language={selectedLanguage} />
      ) : (
        <ScrollableContainer className="flex-1 min-h-0 md:-ml-5">
          {channels.length === 0 ? (
            <div className="flex justify-center items-center h-full w-full">
              <Empty
                description={t("noChannelsFound")}
              />
            </div>
          ) : (
            <ChannelGrid>
              {/* A copy: the prop is the store's frozen array */}
              {[...channels]
                .sort(byLanguage)
                .map((channel) => (
                  <Link
                    key={channel.id}
                    to={`/dictation/video/${channel.id}`}
                    onClick={() => dispatch(setChannelName(channel.name))}
                    state={{ name: channel.name }}
                    className="group block"
                  >
                    <div className="glass-card relative overflow-hidden rounded-2xl group-hover:border-blue-400/40 dark:group-hover:border-blue-400/30">
                      {/* Main image container */}
                      <div className="relative overflow-hidden" style={{ paddingTop: "56.25%" }}>
                        <img
                          alt={channel.name}
                          src={channel.cover_url || channel.image_url}
                          onError={(e) => {
                            // The cover first, then the avatar, then the placeholder
                            const img = e.currentTarget;
                            if (channel.cover_url && img.dataset.fallback !== "avatar") {
                              img.dataset.fallback = "avatar";
                              img.src = channel.image_url;
                            } else {
                              img.src = "/404.jpg";
                            }
                          }}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07]"
                        />
                      
                        {/* Gradient overlay for better text readability */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      
                        {/* Modern language tag */}
                        <div className="absolute bottom-3 left-3">
                          <div className="inline-flex items-center px-3 py-1.5 rounded-full bg-black/35 backdrop-blur-md saturate-150 border border-white/25 text-white text-xs font-semibold shadow-lg [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]">
                            <div 
                              className="w-2 h-2 rounded-full mr-2 animate-pulse" 
                              style={{ backgroundColor: getLanguageColor() }}
                            />
                            {getLanguageDisplay(channel.language)}
                          </div>
                        </div>
                      
                        {/* Hover effect overlay */}
                        <div className="absolute inset-0 bg-blue-500/10 dark:bg-blue-400/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      </div>
                    
                      {/* Content section with fixed height */}
                      <div className="relative h-20 p-3 sm:p-4">
                        {/* Title with fixed height for exactly 2 lines */}
                        <div className="h-10 mb-1 flex items-center justify-center">
                          <h3 className="text-xs md:text-sm font-semibold text-gray-900 dark:text-white line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors duration-300 leading-5 text-center">
                            {channel.name}
                          </h3>
                        </div>
                      
                        {/* Action indicator at bottom-right */}
                        <div className="absolute bottom-3 right-3 sm:right-4">
                          <div className="opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0">
                            <div className="w-6 h-6 rounded-full bg-blue-500 dark:bg-blue-400 flex items-center justify-center">
                              <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
            </ChannelGrid>
          )}
        </ScrollableContainer>
      )}
    </div>
  );
};

export default ChannelList;
