import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  Button,
  Select,
  Space,
  Typography,
  Tag,
  Modal,
  message,
  Form,
} from "antd";
import {
  EditOutlined,
  UndoOutlined,
  CloudDownloadOutlined,
  MergeCellsOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";
import YouTube, { YouTubePlayer } from "react-youtube";
import {
  VideoPlaybackController,
  VideoPlaybackState,
  TranscriptSegment,
} from "@/utils/videoPlaybackUtils";
import { Video, TranscriptItem } from "@/utils/type";
import TranscriptSegmentRow from "./TranscriptSegmentRow";

const { Option } = Select;

// Utility function to format video time
const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);
  return `${mins.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
};

export interface EnhancedTranscriptEditorState {
  isVisible: boolean;
  isLoading: boolean;
  transcriptItems: TranscriptItem[];
  hasUnsavedChanges: boolean;
  video: Video | undefined;
  currentPlayingIndex: number | undefined;
  isVideoPlaying: boolean;
  currentVideoTime: number;
  playbackSpeed: number;
  isSelectionMode: boolean;
  selectedSegments: Set<number>;
  // Enhanced functionality
  filters: string[];
  selectedText: string;
  transcriptHistory: TranscriptItem[][];
  selectedRows: TranscriptItem[];
  timeRecords: {
    [key: string]: {
      start?: number;
      end?: number;
      userRecordedStart?: boolean;
      userRecordedEnd?: boolean;
    };
  };
  editingKey: string;
  isVideoRefined: boolean;
  currentVideoVisibility: string;
}

interface EnhancedTranscriptEditorProps {
  state: EnhancedTranscriptEditorState;
  onStateChange: (changes: Partial<EnhancedTranscriptEditorState>) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
  isMobile: boolean;
}

const EnhancedTranscriptEditor: React.FC<EnhancedTranscriptEditorProps> = ({
  state,
  onStateChange,
  onSave,
  onClose,
  isMobile,
}) => {
  const [youtubePlayer, setYoutubePlayer] = useState<YouTubePlayer | null>(
    null
  );
  const [playbackController, setPlaybackController] =
    useState<VideoPlaybackController | null>(null);
  const [form] = Form.useForm();

  // YouTube Player Functions
  const onYouTubeReady = (event: { target: YouTubePlayer }) => {
    const player = event.target;
    setYoutubePlayer(player);

    const controller = new VideoPlaybackController(player as any, {
      playbackSpeed: state.playbackSpeed,
      onStateChange: (playbackState: VideoPlaybackState) => {
        onStateChange({
          isVideoPlaying: playbackState.isPlaying,
          currentVideoTime: getCurrentVideoTime(),
          currentPlayingIndex: playbackState.isPlaying
            ? state.currentPlayingIndex
            : undefined,
        });
      },
    });

    setPlaybackController(controller);
  };

  const extractVideoId = (url: string): string => {
    const match = url.match(
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/
    );
    return match ? match[1] : "";
  };

  const getCurrentVideoTime = (): number => {
    return youtubePlayer?.getCurrentTime() || 0;
  };

  // Enhanced functions for all the missing operations
  const playTranscriptSegment = async (item: TranscriptItem, index: number) => {
    if (!playbackController) return;

    try {
      onStateChange({ currentPlayingIndex: index, isVideoPlaying: true });

      const segmentKey = `${item.start}-${item.end}`;
      const timeRecord = state.timeRecords[segmentKey] || {};

      const segment: TranscriptSegment = {
        start: timeRecord.start !== undefined ? timeRecord.start : item.start,
        end: timeRecord.end !== undefined ? timeRecord.end : item.end,
        transcript: item.transcript,
      };

      await playbackController.playSegment(segment, () => {
        onStateChange({
          currentPlayingIndex: undefined,
          isVideoPlaying: false,
        });
      });
    } catch (error) {
      console.error("Error playing segment:", error);
      message.error("Failed to play segment");
    }
  };

  const stopPlayback = () => {
    if (playbackController) {
      playbackController.stop();
    }
    onStateChange({ currentPlayingIndex: undefined, isVideoPlaying: false });
  };

  // All the missing functions need to be implemented here
  const isEditing = (item: TranscriptItem): boolean => {
    return state.editingKey === `${item.start}-${item.end}`;
  };

  const edit = (item: TranscriptItem) => {
    const segmentKey = `${item.start}-${item.end}`;
    onStateChange({ editingKey: segmentKey });
  };

  const cancel = () => {
    onStateChange({ editingKey: "" });
  };

  const isItemSelected = (item: TranscriptItem): boolean => {
    const index = state.transcriptItems.indexOf(item);
    return state.selectedSegments.has(index);
  };

  const handleTranscriptSelection = (
    item: TranscriptItem,
    selected: boolean
  ) => {
    const index = state.transcriptItems.indexOf(item);
    const newSelected = new Set(state.selectedSegments);

    if (selected) {
      newSelected.add(index);
    } else {
      newSelected.delete(index);
    }

    onStateChange({
      selectedSegments: newSelected,
      selectedRows: state.transcriptItems.filter((_, i) => newSelected.has(i)),
    });
  };

  // Placeholder implementations for all the missing functions
  const seekToTime = (time: number) => {
    if (youtubePlayer) {
      youtubePlayer.seekTo(time, true);
    }
  };

  const playFromHere = (index: number) => {
    if (state.transcriptItems[index]) {
      playTranscriptSegment(state.transcriptItems[index], index);
    }
  };

  const startTimeRecording = (segmentKey: string) => {
    const currentTime = getCurrentVideoTime();
    const newTimeRecords = {
      ...state.timeRecords,
      [segmentKey]: {
        ...state.timeRecords[segmentKey],
        start: currentTime,
        userRecordedStart: true,
      },
    };
    onStateChange({ timeRecords: newTimeRecords, hasUnsavedChanges: true });
  };

  const endTimeRecording = (segmentKey: string) => {
    const currentTime = getCurrentVideoTime();
    const newTimeRecords = {
      ...state.timeRecords,
      [segmentKey]: {
        ...state.timeRecords[segmentKey],
        end: currentTime,
        userRecordedEnd: true,
      },
    };
    onStateChange({ timeRecords: newTimeRecords, hasUnsavedChanges: true });
  };

  const undoTimeRecording = (segmentKey: string, type: "start" | "end") => {
    const newTimeRecords = { ...state.timeRecords };
    if (type === "start") {
      delete newTimeRecords[segmentKey]?.start;
      if (newTimeRecords[segmentKey]) {
        newTimeRecords[segmentKey].userRecordedStart = false;
      }
    } else {
      delete newTimeRecords[segmentKey]?.end;
      if (newTimeRecords[segmentKey]) {
        newTimeRecords[segmentKey].userRecordedEnd = false;
      }
    }
    onStateChange({ timeRecords: newTimeRecords, hasUnsavedChanges: true });
  };

  const fineTuneStartTime = (segmentKey: string, delta: number) => {
    const record = state.timeRecords[segmentKey];
    const currentStart =
      record?.start !== undefined
        ? record.start
        : state.transcriptItems.find(
            (item) => `${item.start}-${item.end}` === segmentKey
          )?.start || 0;

    const newTimeRecords = {
      ...state.timeRecords,
      [segmentKey]: {
        ...state.timeRecords[segmentKey],
        start: Math.max(0, currentStart + delta),
        userRecordedStart: true,
      },
    };
    onStateChange({ timeRecords: newTimeRecords, hasUnsavedChanges: true });
  };

  const fineTuneEndTime = (segmentKey: string, delta: number) => {
    const record = state.timeRecords[segmentKey];
    const currentEnd =
      record?.end !== undefined
        ? record.end
        : state.transcriptItems.find(
            (item) => `${item.start}-${item.end}` === segmentKey
          )?.end || 0;

    const newTimeRecords = {
      ...state.timeRecords,
      [segmentKey]: {
        ...state.timeRecords[segmentKey],
        end: Math.max(0, currentEnd + delta),
        userRecordedEnd: true,
      },
    };
    onStateChange({ timeRecords: newTimeRecords, hasUnsavedChanges: true });
  };

  const addNewRowBelow = (item: TranscriptItem) => {
    const index = state.transcriptItems.indexOf(item);
    const newItem: TranscriptItem = {
      start: item.end,
      end: item.end + 5, // 5 seconds default
      transcript: "",
    };

    const newItems = [...state.transcriptItems];
    newItems.splice(index + 1, 0, newItem);
    onStateChange({ transcriptItems: newItems, hasUnsavedChanges: true });
  };

  const deleteCurrentRow = (item: TranscriptItem) => {
    const newItems = state.transcriptItems.filter((i) => i !== item);
    onStateChange({ transcriptItems: newItems, hasUnsavedChanges: true });
  };

  const handlePlaybackSpeedChange = (speed: number) => {
    onStateChange({ playbackSpeed: speed });
    if (playbackController) {
      playbackController.setPlaybackSpeed(speed);
    }
    if (youtubePlayer) {
      youtubePlayer.setPlaybackRate(speed);
    }
  };

  // Placeholder functions for operations
  const loadOriginalTranscript = () => {
    message.info("Load original transcript functionality to be implemented");
  };

  const undoMerge = () => {
    message.info("Undo merge functionality to be implemented");
  };

  const autoMergeTranscripts = () => {
    message.info("Auto merge functionality to be implemented");
  };

  const mergeTranscripts = () => {
    message.info("Merge selected functionality to be implemented");
  };

  const addToFilters = () => {
    message.info("Add to filter functionality to be implemented");
  };

  const saveFilters = () => {
    message.info("Save filters functionality to be implemented");
  };

  const applyAllFilters = () => {
    message.info("Apply filters functionality to be implemented");
  };

  const trimSpaces = () => {
    message.info("Trim spaces functionality to be implemented");
  };

  const toggleVideoRefinedStatus = () => {
    message.info("Toggle refined status functionality to be implemented");
  };

  const toggleVideoVisibility = () => {
    message.info("Toggle visibility functionality to be implemented");
  };

  const updateFullTranscript = () => {
    onSave();
  };

  const removeFilter = (filter: string) => {
    const newFilters = state.filters.filter((f) => f !== filter);
    onStateChange({ filters: newFilters });
  };

  const renderContent = () => (
    <div className="h-full flex flex-col">
      {/* Top Section: Player + Controls */}
      <div className={`flex-shrink-0 border-b border-black/[0.06] dark:border-white/10 ${isMobile ? 'p-2' : 'p-4'}`}>
        <div className={`grid grid-cols-1 gap-2 ${isMobile ? '' : 'lg:grid-cols-2 gap-4'}`}>
          {/* Left Column: YouTube Player */}
          {state.video && (
            <div className={`admin-panel rounded-lg ${isMobile ? 'p-2' : 'p-3'}`}>
              <div className="mb-2 flex justify-between items-center">
                {isMobile ? (
                  <Button
                    type="text"
                    icon={<ArrowLeftOutlined />}
                    onClick={onClose}
                    className="text-gray-900 dark:text-white font-medium"
                  ></Button>
                ) : (
                  <Typography.Text
                    strong
                    className="text-gray-900 dark:text-white text-sm"
                  >
                    Video Player
                  </Typography.Text>
                )}
                <Space size="small">
                  {/* Transcript Count Display */}
                  <div className="flex items-center space-x-2">
                    <span className="admin-count" data-tone="indigo">
                      {state.transcriptItems.length} items
                    </span>
                    {state.selectedRows.length > 0 && (
                      <span className="admin-count" data-tone="green">
                        {state.selectedRows.length} selected
                      </span>
                    )}
                  </div>

                  <Typography.Text className="text-gray-700 dark:text-gray-300 text-xs">
                    Speed:
                  </Typography.Text>
                  <Select
                    value={state.playbackSpeed}
                    onChange={handlePlaybackSpeedChange}
                    size="small"
                    style={{ width: 70 }}
                  >
                    <Option value={0.25}>0.25x</Option>
                    <Option value={0.5}>0.5x</Option>
                    <Option value={0.75}>0.75x</Option>
                    <Option value={1}>1x</Option>
                    <Option value={1.25}>1.25x</Option>
                    <Option value={1.5}>1.5x</Option>
                    <Option value={2}>2x</Option>
                  </Select>
                  {youtubePlayer && (
                    <Typography.Text className="text-xs text-gray-600 dark:text-gray-400">
                      {formatTime(getCurrentVideoTime())}
                    </Typography.Text>
                  )}
                </Space>
              </div>
              <div className={`relative w-full overflow-hidden rounded-lg ${isMobile ? 'h-[120px]' : 'h-[180px]'}`}>
                <YouTube
                  videoId={extractVideoId(state.video.link)}
                  onReady={onYouTubeReady}
                  opts={{
                    width: "100%",
                    height: isMobile ? "120" : "180",
                    playerVars: {
                      autoplay: 0,
                      controls: 1,
                      disablekb: 0,
                      fs: 1,
                      iv_load_policy: 3,
                      modestbranding: 1,
                      rel: 0,
                      showinfo: 0,
                      cc_load_policy: 0,
                    },
                  }}
                  className="absolute top-0 left-0 w-full h-full"
                />
              </div>
            </div>
          )}

          {/* Right Column: Filters and Controls - Hidden on mobile */}
          {!isMobile && (
          <div className="space-y-3">
            {/* Filter Status */}
            <div className="admin-panel p-3 rounded-lg">
              <div className="mb-2">
                <Typography.Text
                  strong
                  className="text-gray-900 dark:text-white text-sm"
                >
                  Selected Text:
                </Typography.Text>
                <Typography.Text
                  code
                  className="ml-2 text-gray-800 dark:text-gray-200 text-xs"
                >
                  {state.selectedText || "None"}
                </Typography.Text>
              </div>

              <div className="mb-2">
                <Typography.Text
                  strong
                  className="text-gray-900 dark:text-white text-sm"
                >
                  Filters:
                </Typography.Text>
                <Typography.Text className="ml-2 text-xs text-gray-600 dark:text-gray-400">
                  ({state.filters.length} filters)
                </Typography.Text>
              </div>

              <div className="max-h-16 overflow-y-auto">
                {state.filters.length > 0 ? (
                  state.filters.map((filter, index) => (
                    <Tag
                      key={index}
                      closable
                      onClose={() => removeFilter(filter)}
                      color="blue"
                      className="mb-1 mr-1 text-xs"
                    >
                      {filter}
                    </Tag>
                  ))
                ) : (
                  <Typography.Text className="text-xs text-gray-500 dark:text-gray-400">
                    No filters found
                  </Typography.Text>
                )}
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className={`flex flex-wrap justify-between items-center ${isMobile ? 'mt-2 gap-1' : 'mt-4 gap-2'}`}>
          {/* Left Side: Transcript Operations */}
          <Space wrap size={isMobile ? "small" : "middle"}>
            <Button
              onClick={loadOriginalTranscript}
              icon={<CloudDownloadOutlined />}
              size="small"
            >
              Restore
            </Button>
            <Button
              onClick={undoMerge}
              disabled={state.transcriptHistory.length === 0}
              icon={<UndoOutlined />}
              size="small"
            >
              Undo
            </Button>
            <Button
              onClick={autoMergeTranscripts}
              icon={<MergeCellsOutlined />}
              size="small"
            >
              Auto Merge
            </Button>
            <Button
              onClick={mergeTranscripts}
              disabled={state.selectedRows.length < 2}
              icon={<MergeCellsOutlined />}
              size="small"
            >
              Merge Selected
            </Button>
          </Space>

          {/* Right Side: Filter Operations & Update */}
          <Space wrap size={isMobile ? "small" : "middle"}>
            <Button
              onClick={addToFilters}
              disabled={!state.selectedText}
              size="small"
            >
              Add to Filter
            </Button>
            <Button
              onClick={saveFilters}
              disabled={state.filters.length === 0}
              size="small"
            >
              Save Filters ({state.filters.length})
            </Button>
            <Button
              onClick={applyAllFilters}
              disabled={state.filters.length === 0}
              size="small"
            >
              Apply Filters ({state.filters.length})
            </Button>
            <Button
              onClick={trimSpaces}
              icon={<MergeCellsOutlined />}
              size="small"
            >
              Trim Spaces
            </Button>
            <Button
              onClick={toggleVideoRefinedStatus}
              type={state.isVideoRefined ? "default" : "primary"}
              size="small"
              data-tone="green"
              className={state.isVideoRefined ? "admin-btn-tone" : undefined}
            >
              {state.isVideoRefined ? "Refined ✓" : "Mark as Refined"}
            </Button>
            <Button
              onClick={toggleVideoVisibility}
              size="small"
              data-tone={state.currentVideoVisibility === "public" ? "green" : "red"}
              className="admin-btn-tone"
              icon={
                state.currentVideoVisibility === "public" ? (
                  <EyeOutlined />
                ) : (
                  <EyeInvisibleOutlined />
                )
              }
            >
              {state.currentVideoVisibility === "public" ? "Public" : "Private"}
            </Button>
            <Button
              loading={state.isLoading}
              onClick={updateFullTranscript}
              type="primary"
              size="small"
            >
              Update
            </Button>
          </Space>
        </div>
      </div>

      {/* Bottom Section: Transcript List */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <Form form={form} component={false} className="flex-1 flex flex-col">
          {/* Card-Based Transcript Editor */}
          <div
            className="ts-list flex-1 min-h-0 overflow-y-auto"
          >
            {state.isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="text-center">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                  <p className="mt-2 text-gray-600 dark:text-gray-400">
                    Loading transcript...
                  </p>
                </div>
              </div>
            ) : state.transcriptItems.length === 0 ? (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                No transcript segments available
              </div>
            ) : (
              state.transcriptItems.map((item, index) => {
                const segmentKey = `${item.start}-${item.end}`;
                const timeRecord = state.timeRecords[segmentKey] || {};
                const isItemEditing = isEditing(item);
                const isItemPlaying = state.currentPlayingIndex === index;

                return (
                  <TranscriptSegmentRow
                    key={segmentKey}
                    item={item}
                    index={index}
                    isEditing={isItemEditing}
                    isPlaying={isItemPlaying}
                    isPlayerReady={!!youtubePlayer}
                    isSelected={isItemSelected(item)}
                    timeRecord={timeRecord}
                    onEdit={() => edit(item)}
                    onSave={(transcript) => {
                      // Update the form field value and save
                      form.setFieldsValue({ transcript });

                      // Manually update the transcript instead of using the original saveTranscript
                      const newData = [...state.transcriptItems];
                      const segmentIndex = newData.findIndex(
                        (segment) =>
                          `${segment.start}-${segment.end}` === segmentKey
                      );
                      if (segmentIndex > -1) {
                        newData[segmentIndex] = {
                          ...newData[segmentIndex],
                          transcript,
                        };
                        onStateChange({
                          transcriptItems: newData,
                          editingKey: "",
                          hasUnsavedChanges: true,
                        });
                      }
                    }}
                    onCancel={cancel}
                    onTogglePlay={() => {
                      if (isItemPlaying) {
                        stopPlayback();
                      } else {
                        playTranscriptSegment(item, index);
                      }
                    }}
                    onPlayFromHere={() => playFromHere(index)}
                    onSeek={(edge) =>
                      seekToTime(timeRecord[edge] ?? item[edge])
                    }
                    onRecord={(edge) =>
                      edge === "start"
                        ? startTimeRecording(segmentKey)
                        : endTimeRecording(segmentKey)
                    }
                    onUndoRecord={(edge) => undoTimeRecording(segmentKey, edge)}
                    onNudge={(edge, delta) =>
                      edge === "start"
                        ? fineTuneStartTime(segmentKey, delta)
                        : fineTuneEndTime(segmentKey, delta)
                    }
                    onAddRow={() => addNewRowBelow(item)}
                    onDelete={() => deleteCurrentRow(item)}
                    onSelect={(selected) =>
                      handleTranscriptSelection(item, selected)
                    }
                  />
                );
              })
            )}
          </div>
        </Form>
      </div>
    </div>
  );

  if (isMobile) {
    if (!state.isVisible) return null;
    // On the page body, so it covers the bottom navigation as well
    return createPortal(
      <div className="admin-glass admin-sheet fixed inset-0 z-50">
        {renderContent()}
      </div>,
      document.body
    );
  } else {
    return (
      <Modal
        title={
          <div className="flex items-center">
            <EditOutlined className="mr-2 text-purple-600" />
            <span>Edit Transcript - {state.video?.title}</span>
          </div>
        }
        open={state.isVisible}
        onCancel={onClose}
        footer={null}
        width="95%"
        className="max-w-4xl"
        style={{
          top: 10,
        }}
        bodyStyle={{
          height: "85vh",
          padding: 0,
          overflow: "hidden",
        }}
        maskClosable={false}
        destroyOnClose
      >
        {renderContent()}
      </Modal>
    );
  }
};

export default EnhancedTranscriptEditor;
