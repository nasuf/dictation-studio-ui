import React, { useEffect, useState } from "react";
import { Input, message } from "antd";
import {
  CaretRightOutlined,
  CheckOutlined,
  DeleteOutlined,
  FieldTimeOutlined,
  LeftOutlined,
  PauseOutlined,
  PlusOutlined,
  RightOutlined,
  RollbackOutlined,
  ScissorOutlined,
  StepForwardOutlined,
} from "@ant-design/icons";
import { ReviewKind, TranscriptItem } from "@/utils/type";

export type SegmentEdge = "start" | "end";

export const REVIEW_LABELS: Record<ReviewKind, string> = {
  text: "Text may not match the audio",
  time: "Times may be off",
  added: "Words added from the audio",
  changed: "Words changed to what was heard",
  dropped: "Caption words removed",
  missing: "Audio may have words the text lacks",
};

export interface RowReview {
  kinds: ReviewKind[];
  details: string[];
  // The mark Next/Previous is on
  current: boolean;
}

const NUDGE = 0.05;

const formatTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 100);
  return `${mins.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
};

interface TimeControlProps {
  edge: SegmentEdge;
  value: number;
  // Recorded or nudged in this session, and not saved yet
  recorded: boolean;
  isPlayerReady: boolean;
  onSeek: () => void;
  onRecord: () => void;
  onUndo: () => void;
  onNudge: (delta: number) => void;
}

// One edge of a row: its time (click to jump there), nudges either side, and a button that
// sets it to the playhead
const TimeControl: React.FC<TimeControlProps> = ({
  edge,
  value,
  recorded,
  isPlayerReady,
  onSeek,
  onRecord,
  onUndo,
  onNudge,
}) => {
  const label = edge === "start" ? "Start" : "End";
  return (
    <div className="seg-time" data-recorded={recorded}>
      <span className="seg-time-label">{label}</span>
      <button
        type="button"
        className="seg-time-btn"
        onClick={() => onNudge(-NUDGE)}
        title={`${label} −${NUDGE}s`}
        aria-label={`${label} minus ${NUDGE} seconds`}
      >
        <LeftOutlined />
      </button>
      <button
        type="button"
        className="seg-time-value"
        onClick={onSeek}
        disabled={!isPlayerReady}
        title={`Jump to the ${edge}`}
      >
        {formatTime(value)}
      </button>
      <button
        type="button"
        className="seg-time-btn"
        onClick={() => onNudge(NUDGE)}
        title={`${label} +${NUDGE}s`}
        aria-label={`${label} plus ${NUDGE} seconds`}
      >
        <RightOutlined />
      </button>
      <button
        type="button"
        className="seg-time-btn"
        data-role="record"
        onClick={onRecord}
        disabled={!isPlayerReady}
        title={`Set the ${edge} to the playback position`}
        aria-label={`Set ${edge} to playback position`}
      >
        <FieldTimeOutlined />
      </button>
      <button
        type="button"
        className="seg-time-btn"
        data-role="undo"
        onClick={onUndo}
        disabled={!recorded}
        tabIndex={recorded ? 0 : -1}
        title={`Undo the ${edge} change`}
        aria-label={`Undo ${edge} change`}
      >
        <RollbackOutlined />
      </button>
    </div>
  );
};

interface Props {
  item: TranscriptItem;
  index: number;
  isEditing: boolean;
  isPlaying: boolean;
  isPlayerReady: boolean;
  isSelected: boolean;
  timeRecord: { start?: number; end?: number };
  onSelect: (selected: boolean) => void;
  onTogglePlay: () => void;
  onPlayFromHere: () => void;
  onSeek: (edge: SegmentEdge) => void;
  onRecord: (edge: SegmentEdge) => void;
  onUndoRecord: (edge: SegmentEdge) => void;
  onNudge: (edge: SegmentEdge, delta: number) => void;
  onEdit: () => void;
  onSave: (transcript: string) => void;
  onCancel: () => void;
  onAddRow: () => void;
  onDelete: () => void;
  // Words the user highlighted in a row, for the filter list
  onSelectText?: (text: string) => void;
  // While editing: split at the caret
  onSplit?: (head: string, tail: string) => void;
  // Split at the playback position
  onSplitAtPlayhead?: () => void;
  // Places auto-refine wasn't sure of in this row
  review?: RowReview;
  onResolveReview?: () => void;
}

// One transcript segment on a single compact row: select and play on the left, its two times,
// the text (click to edit in place), and the row actions on the right. On narrow lists the
// row wraps (see .seg-row in global.css).
const TranscriptSegmentRow: React.FC<Props> = ({
  item,
  index,
  isEditing,
  isPlaying,
  isPlayerReady,
  isSelected,
  timeRecord,
  onSelect,
  onTogglePlay,
  onPlayFromHere,
  onSeek,
  onRecord,
  onUndoRecord,
  onNudge,
  onEdit,
  onSave,
  onCancel,
  onAddRow,
  onDelete,
  onSelectText,
  onSplit,
  onSplitAtPlayhead,
  review,
  onResolveReview,
}) => {
  const [text, setText] = useState(item.transcript);
  // Caret offset inside the editor, used as the split point
  const [caret, setCaret] = useState<number | null>(null);

  useEffect(() => {
    setText(item.transcript);
    setCaret(null);
  }, [item.transcript, isEditing]);

  const trackCaret = (e: React.SyntheticEvent<HTMLTextAreaElement>) =>
    setCaret(e.currentTarget.selectionStart);

  const canSplit =
    caret !== null &&
    text.slice(0, caret).trim().length > 0 &&
    text.slice(caret).trim().length > 0;

  const splitAtCaret = () => {
    if (!onSplit || caret === null) return;
    const head = text.slice(0, caret).trim();
    const tail = text.slice(caret).trim();
    if (!head || !tail) {
      message.warning("Place the cursor where both sides have text");
      return;
    }
    onSplit(head, tail);
  };

  // A click edits the row; a click that ends a highlight picks the words for a filter instead
  const handleTextClick = () => {
    const highlighted = window.getSelection()?.toString().trim();
    if (highlighted && onSelectText) {
      onSelectText(highlighted);
      return;
    }
    onEdit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSave(text);
    } else if (e.key === "Escape") {
      // Cancel the edit, not the whole modal
      e.preventDefault();
      e.stopPropagation();
      onCancel();
    }
  };

  const start = timeRecord.start ?? item.start;
  const end = timeRecord.end ?? item.end;

  return (
    <div
      className="seg-row"
      data-segment-key={`${item.start}-${item.end}`}
      data-selected={isSelected}
      data-playing={isPlaying}
      data-editing={isEditing}
      data-review={review ? (review.current ? "current" : "open") : undefined}
    >
      <div className="seg-row-lead">
        <input
          type="checkbox"
          className="seg-check"
          checked={isSelected}
          onChange={(e) => onSelect(e.target.checked)}
          aria-label={`Select row ${index + 1}`}
        />
        <button
          type="button"
          className="seg-play"
          data-on={isPlaying}
          onClick={onTogglePlay}
          disabled={!isPlayerReady}
          title={isPlaying ? "Stop" : "Play this row"}
          aria-label={isPlaying ? "Stop" : `Play row ${index + 1}`}
        >
          {isPlaying ? <PauseOutlined /> : <CaretRightOutlined />}
        </button>
        <span className="seg-index">{index + 1}</span>
      </div>

      <div className="seg-row-times">
        {(["start", "end"] as const).map((edge) => (
          <React.Fragment key={edge}>
            {edge === "end" && <span className="seg-time-sep" aria-hidden>→</span>}
            <TimeControl
            edge={edge}
            value={edge === "start" ? start : end}
            recorded={timeRecord[edge] !== undefined}
            isPlayerReady={isPlayerReady}
            onSeek={() => onSeek(edge)}
            onRecord={() => onRecord(edge)}
            onUndo={() => onUndoRecord(edge)}
            onNudge={(delta) => onNudge(edge, delta)}
            />
          </React.Fragment>
        ))}
      </div>

      <div className="seg-row-text">
        {isEditing ? (
          <div className="seg-editor">
            <Input.TextArea
              value={text}
              autoFocus
              autoSize={{ minRows: 1, maxRows: 6 }}
              onChange={(e) => {
                setText(e.target.value);
                setCaret(e.target.selectionStart);
              }}
              onSelect={trackCaret}
              onKeyUp={trackCaret}
              onClick={trackCaret}
              onKeyDown={handleKeyDown}
              placeholder="Transcript text"
            />
            <div className="seg-editor-actions">
              <button
                type="button"
                className="seg-btn seg-btn-xs"
                data-tone="green"
                data-on
                onClick={() => onSave(text)}
              >
                <CheckOutlined className="mr-1" />
                Save
              </button>
              {onSplit && (
                <button
                  type="button"
                  className="seg-btn seg-btn-xs"
                  data-tone="amber"
                  onClick={splitAtCaret}
                  disabled={!canSplit}
                  title="Place the cursor at the break point, then split this row in two"
                >
                  <ScissorOutlined className="mr-1" />
                  Split at cursor
                </button>
              )}
              <button
                type="button"
                className="seg-btn seg-btn-xs"
                data-tone="neutral"
                onClick={onCancel}
              >
                Cancel
              </button>
              <span className="seg-editor-hint">Enter save · Esc cancel</span>
            </div>
          </div>
        ) : (
          <p className="seg-text" onClick={handleTextClick} title="Click to edit (Shift+Enter adds a line break while editing)">
            {item.transcript || <span className="seg-text-empty">Empty row, click to type</span>}
          </p>
        )}
        {review && (
          <div className="seg-review">
            <div className="seg-review-kinds">
              {review.kinds.map((kind) => (
                <span key={kind} className="seg-review-kind" data-kind={kind}>
                  {REVIEW_LABELS[kind]}
                </span>
              ))}
              {onResolveReview && (
                <button
                  type="button"
                  className="seg-btn seg-btn-xs"
                  data-tone="green"
                  onClick={onResolveReview}
                  title="Checked: remove this row's marks"
                >
                  <CheckOutlined className="mr-1" />
                  Checked
                </button>
              )}
            </div>
            {review.details.map((detail, i) => (
              <p key={i} className="seg-review-detail">
                {detail}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="seg-row-actions">
        <button
          type="button"
          className="seg-icon"
          data-tone="violet"
          onClick={onPlayFromHere}
          disabled={!isPlayerReady}
          title="Play from here"
          aria-label="Play from here"
        >
          <StepForwardOutlined />
        </button>
        {onSplitAtPlayhead && (
          <button
            type="button"
            className="seg-icon"
            data-tone="amber"
            onClick={onSplitAtPlayhead}
            disabled={item.transcript.trim().length < 2}
            title="Split this row at the playback position"
            aria-label="Split at playback position"
          >
            <ScissorOutlined />
          </button>
        )}
        <button
          type="button"
          className="seg-icon"
          data-tone="green"
          onClick={onAddRow}
          title="Add a row below"
          aria-label="Add a row below"
        >
          <PlusOutlined />
        </button>
        <button
          type="button"
          className="seg-icon"
          data-tone="red"
          onClick={onDelete}
          title="Delete this row"
          aria-label="Delete this row"
        >
          <DeleteOutlined />
        </button>
      </div>
    </div>
  );
};

export default TranscriptSegmentRow;
