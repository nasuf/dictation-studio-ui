import { CoachHistory } from "@/components/dictation/video/CoachPractice";
import React, { useState, useEffect, useRef } from "react";
import { Layout, Menu, Empty } from "antd";
import { api } from "@/api/api";
import {
  ScrollableContainer,
  VideoCardGrid,
} from "@/components/dictation/video/Widget";
import VideoCard from "@/components/dictation/video/VideoCard";
import { Channel, ProgressData } from "@/utils/type";
import { useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { LANGUAGES, VISIBILITY_OPTIONS } from "@/utils/const";
import { useTranslation } from "react-i18next";
import GlideHighlight from "@/components/GlideHighlight";
import ScrollingText from "@/components/ScrollingText";

const { Content, Sider } = Layout;

// The channel's icon, or its first letter when there is none or it fails to load: as in the
// dictation sider's channel list
const ChannelIcon: React.FC<{ name: string; src?: string }> = ({ name, src }) => {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img src={src} alt={name} className="w-6 h-6 rounded-full object-cover flex-shrink-0" onError={() => setFailed(true)} />
    );
  }
  return (
    <div className="w-6 h-6 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center flex-shrink-0">
      <span className="text-xs text-gray-600 dark:text-gray-400 font-medium">{name.charAt(0).toUpperCase()}</span>
    </div>
  );
};

const UserProgress: React.FC = () => {
  const [allProgress, setAllProgress] = useState<ProgressData[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [loadedImages, setLoadedImages] = useState<{ [key: string]: boolean }>(
    {}
  );
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const menuRef = useRef<HTMLDivElement>(null);
  // Progress records carry no channel icons; the channel list does
  const storedChannels = useSelector((state: RootState) => state.videoProgress.channels);
  const [fetchedChannels, setFetchedChannels] = useState<Channel[]>([]);
  const channelInfo = storedChannels.length ? storedChannels : fetchedChannels;

  useEffect(() => {
    if (storedChannels.length) return;
    api
      .getChannels(VISIBILITY_OPTIONS.Public, LANGUAGES.All)
      .then((response) => Array.isArray(response.data) && setFetchedChannels(response.data))
      .catch(() => undefined);
  }, [storedChannels.length]);

  useEffect(() => {
    const fetchAllProgress = async () => {
      try {
        const response = await api.getAllProgress();
        const data = response.data;
        setAllProgress(data.progress);
        if (data.progress.length > 0) {
          setSelectedChannel(data.progress[0].channelId);
        }
        setLoadedImages(
          data.progress.reduce(
            (acc: { [key: string]: boolean }, item: ProgressData) => {
              acc[item.videoId] = false;
              return acc;
            },
            {}
          )
        );
      } catch (error) {
        console.error("Error fetching progress:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchAllProgress();
  }, []);

  const channels = Array.from(
    new Set(allProgress.map((item) => item.channelId))
  );

  const filteredVideos = allProgress.filter(
    (item) => item.channelId === selectedChannel
  );

  const handleImageLoad = (videoId: string) => {
    setLoadedImages((prev) => ({ ...prev, [videoId]: true }));
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 md:h-20 md:w-20 border-2 border-blue-500/20 border-t-blue-500"></div>
      </div>
    );
  }


  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-end mb-2"><CoachHistory /></div>
      <Layout className="min-h-0 flex-1 bg-transparent">
      {allProgress.length === 0 ? (
        <div className="flex items-center justify-center h-full w-full">
          <Empty
            description={
              <span className="text-gray-500 dark:text-gray-400">
                {t("noProgressDataAvailable")}
              </span>
            }
          />
        </div>
      ) : (
        <>
          <Sider
            className="modern-sider"
            width={200}
            // The selected row's glow may spill past the sider's edge, as on the dictation pages
            style={{
              overflow: "visible",
              height: "100%",
            }}
          >
            {/* Pulled out by its own padding: a scrolling box clips at its edge, and the selected
                row's glow needs room on the left */}
            <div
              ref={menuRef}
              className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar relative z-10 -ml-6"
              style={{ height: "calc(100% - 2rem)", padding: "1rem 0 1rem 1.5rem" }}
            >
              <GlideHighlight
                containerRef={menuRef}
                itemSelector="li.ant-menu-item"
                activeSelector="li.ant-menu-item-selected"
              />
              <Menu
                mode="inline"
                selectedKeys={[selectedChannel || ""]}
                style={{
                  background: "transparent",
                  border: "none",
                  minHeight: "auto",
                }}
                className="sider-menu glide-list bg-transparent"
                theme="light"
                onSelect={({ key }) => setSelectedChannel(key)}
              >
                {channels.map((channelId) => {
                  const channel = channelInfo.find((item) => item.id === channelId);
                  const name =
                    allProgress.find((item) => item.channelId === channelId)?.channelName || channel?.name || channelId;
                  return (
                    <Menu.Item key={channelId} className="modern-menu-item-sider sider-video-item">
                      {/* The same row as the dictation sider's channel links; this one only selects */}
                      <a className="flex items-center gap-3 min-w-0">
                        <ChannelIcon name={name} src={channel?.image_url} />
                        <ScrollingText text={name} className="flex-1 min-w-0" />
                      </a>
                    </Menu.Item>
                  );
                })}
              </Menu>
            </div>
          </Sider>
          <Content className="overflow-hidden bg-transparent">
            <ScrollableContainer className="h-full overflow-y-auto custom-scrollbar">
              <VideoCardGrid>
                {filteredVideos.map((video) => (
                  <VideoCard
                    key={video.videoId}
                    videoId={video.videoId}
                    videoTitle={video.videoTitle || ""}
                    progress={video.overallCompletion || 0}
                    isImageLoaded={loadedImages[video.videoId] || false}
                    onImageLoad={handleImageLoad}
                    linkPath={selectedChannel ? `/dictation/video/${selectedChannel}/${video.videoId}` : undefined}
                  />
                ))}
              </VideoCardGrid>
            </ScrollableContainer>
          </Content>
        </>
      )}
      </Layout>
    </div>
  );
};

export default UserProgress;
