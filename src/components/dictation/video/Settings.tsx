import React from "react";
import { Slider, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { ShortcutKeys } from "@/utils/type";
import {
  PlayCircleOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  KeyOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";

interface SettingsProps {
  playbackSpeed: number;
  autoRepeat: number;
  shortcuts: ShortcutKeys;
  handleSpeedChange: (newSpeed: number) => void;
  handleAutoRepeatChange: (value: number) => void;
  handleShortcutSet: (key: string) => void;
  settingShortcut: string | null;
}

// 键码到用户友好名称的映射
export const keyCodeToDisplayName = (keyCode: string): string => {
  const keyMap: { [key: string]: string } = {
    Enter: "Enter",
    Tab: "Tab",
    Space: "Space",
    ControlLeft: "Ctrl",
    ControlRight: "Ctrl",
    ShiftLeft: "Shift",
    ShiftRight: "Shift",
    AltLeft: "Alt",
    AltRight: "Alt",
    MetaLeft: "Cmd",
    MetaRight: "Cmd",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Escape: "Esc",
    Backspace: "Backspace",
    Delete: "Delete",
    Home: "Home",
    End: "End",
    PageUp: "Page Up",
    PageDown: "Page Down",
  };

  // 处理字母键
  if (keyCode.startsWith("Key")) {
    return keyCode.replace("Key", "");
  }

  // 处理数字键
  if (keyCode.startsWith("Digit")) {
    return keyCode.replace("Digit", "");
  }

  // 处理F键
  if (keyCode.startsWith("F") && keyCode.length <= 3) {
    return keyCode;
  }

  return keyMap[keyCode] || keyCode;
};

// 获取快捷键功能的图标
const getShortcutIcon = (key: string) => {
  const iconMap = {
    repeat: <PlayCircleOutlined />,
    prev: <StepBackwardOutlined />,
    next: <StepForwardOutlined />,
  };
  return iconMap[key as keyof typeof iconMap] || <KeyOutlined />;
};

// 获取快捷键功能的描述
const getShortcutDescription = (key: string, t: any) => {
  const descMap = {
    repeat: t("repeatCurrentSentence") || "Repeat current sentence",
    prev: t("playPreviousSentence") || "Play previous sentence",
    next: t("playNextSentence") || "Play next sentence",
  };
  return descMap[key as keyof typeof descMap] || "";
};

const Settings: React.FC<SettingsProps> = ({
  playbackSpeed,
  autoRepeat,
  shortcuts,
  handleSpeedChange,
  handleAutoRepeatChange,
  handleShortcutSet,
  settingShortcut,
}) => {
  const { t } = useTranslation();

  const handleShortcutClick = (key: string) => {
    handleShortcutSet(key);
  };

  // Remove handleKeyCapture - let parent component handle all keyboard events

  return (
    <div className="space-y-6">
      {/* Playback speed */}
      <div>
        <div className="flex items-baseline justify-between mb-1">
          <h6 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{t("playbackSpeed")}</h6>
          <span className="text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
            {playbackSpeed}x
          </span>
        </div>
        <Slider
          min={0.5}
          max={2}
          step={0.1}
          value={playbackSpeed}
          onChange={handleSpeedChange}
          tooltip={{ formatter: (value) => `${value}x` }}
        />
        <div className="flex justify-between text-xs text-gray-400 dark:text-gray-500 -mt-1">
          <span>0.5x</span>
          <span>2.0x</span>
        </div>
      </div>

      {/* Auto repeat */}
      <div>
        <h6 className="text-sm font-semibold mb-2 text-gray-800 dark:text-gray-200">{t("autoRepeat")}</h6>
        <div className="glass-segmented w-full !flex">
          {[0, 1, 2, 3].map((times) => (
            <button
              key={times}
              type="button"
              onClick={() => handleAutoRepeatChange(times)}
              className="glass-segmented-item flex-1"
              data-active={autoRepeat === times}
            >
              {times === 0 ? t("off") : t(["onceTime", "twiceTimes", "threeTimes"][times - 1])}
            </button>
          ))}
        </div>
      </div>

      {/* Shortcuts */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <h6 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{t("shortcutKeys")}</h6>
          <Tooltip title={t("shortcutKeysHelp")}>
            <InfoCircleOutlined className="text-gray-400 text-xs" />
          </Tooltip>
        </div>

        <div className="space-y-2">
          {Object.entries(shortcuts).map(([key, value]) => {
            const setting = settingShortcut === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleShortcutClick(key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-300 border ${
                  setting
                    ? "border-indigo-400 bg-indigo-500/10 dark:border-indigo-500 dark:bg-indigo-400/10"
                    : "border-transparent bg-gray-900/[0.04] hover:bg-gray-900/[0.07] dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                }`}
              >
                <span className="text-base text-gray-400 dark:text-gray-500">{getShortcutIcon(key)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{t(key)}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {getShortcutDescription(key, t)}
                  </span>
                </span>
                {setting ? (
                  <span className="flex-shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-600 bg-indigo-500/15 dark:text-indigo-200 animate-pulse">
                    {t("pressKey")}
                  </span>
                ) : (
                  <kbd className="flex-shrink-0 min-w-[56px] text-center px-2.5 py-1 rounded-lg border border-gray-300 border-b-2 bg-white text-xs font-sans font-medium text-gray-600 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-200">
                    {value ? keyCodeToDisplayName(value) : t("notSet")}
                  </kbd>
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300/90">
          <strong>{t("tip")}:</strong> {t("shortcutKeysTip")}
        </p>
      </div>
    </div>
  );
};

export default Settings;
