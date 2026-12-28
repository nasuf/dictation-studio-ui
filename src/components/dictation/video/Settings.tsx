import React from "react";
import { Select, Slider, Tooltip } from "antd";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { ShortcutKeys } from "@/utils/type";
import { AFTER_MISTAKE, type AfterMistake } from "@/utils/afterMistake";
import { SHORTCUT_OPTIONS, keyCodeToDisplayName, sameKey } from "@/utils/shortcutKeys";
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
  onMistake: AfterMistake;
  onMistakeChange: (option: AfterMistake) => void;
  // Picking a key changes only this draft; the modal applies it when it closes
  onShortcutsChange: (shortcuts: ShortcutKeys) => void;
}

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
  onMistake,
  onMistakeChange,
  onShortcutsChange,
}) => {
  const { t } = useTranslation();

  // A key already used by another action trades places with it, so no two actions share a key
  const pickKey = (action: keyof ShortcutKeys, code: string) => {
    const next = { ...shortcuts, [action]: code };
    const other = (Object.keys(shortcuts) as (keyof ShortcutKeys)[]).find(
      (key) => key !== action && sameKey(shortcuts[key], code)
    );
    if (other) next[other] = shortcuts[action];
    onShortcutsChange(next);
  };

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
          tooltip={{ formatter: (value) => `${value}x`, arrow: false }}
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
              {autoRepeat === times && (
                <motion.span
                  layoutId="auto-repeat"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="glass-segmented-pill"
                />
              )}
              <span className="relative">
                {times === 0 ? t("off") : t(["onceTime", "twiceTimes", "threeTimes"][times - 1])}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* After a typed answer that isn't fully right */}
      <div>
        <h6 id="after-mistake" className="text-sm font-semibold mb-2 text-gray-800 dark:text-gray-200">{t("afterMistake")}</h6>
        <div role="radiogroup" aria-labelledby="after-mistake" className="glass-segmented w-full !flex">
          {AFTER_MISTAKE.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={onMistake === option}
              onClick={() => onMistakeChange(option)}
              className="glass-segmented-item flex-1"
              data-active={onMistake === option}
            >
              {onMistake === option && (
                <motion.span
                  layoutId="after-mistake"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="glass-segmented-pill"
                />
              )}
              <span className="relative">{t(`afterMistake_${option}`)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t(`afterMistakeHint_${onMistake}`)}</p>
      </div>

      {/* Shortcuts */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <h6 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{t("shortcutKeys")}</h6>
          <Tooltip title={t("shortcutKeysPickHelp")}>
            <InfoCircleOutlined className="text-gray-400 text-xs" />
          </Tooltip>
        </div>

        <div className="space-y-2">
          {(Object.keys(shortcuts) as (keyof ShortcutKeys)[]).map((action) => {
            const value = shortcuts[action];
            // Keys saved before the list existed stay selectable
            const codes = SHORTCUT_OPTIONS.some((code) => sameKey(code, value))
              ? SHORTCUT_OPTIONS
              : [value, ...SHORTCUT_OPTIONS];
            return (
              <div
                key={action}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-gray-900/[0.04] dark:bg-white/[0.04]"
              >
                <span className="text-base text-gray-400 dark:text-gray-500">{getShortcutIcon(action)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{t(action)}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {getShortcutDescription(action, t)}
                  </span>
                </span>
                <Select
                  value={codes.find((code) => sameKey(code, value)) ?? value}
                  onChange={(code) => pickKey(action, code)}
                  popupMatchSelectWidth={false}
                  // Every key fits without scrolling
                  listHeight={360}
                  className="w-[132px] flex-shrink-0"
                  aria-label={t(action)}
                  options={codes.map((code) => {
                    const owner = (Object.keys(shortcuts) as (keyof ShortcutKeys)[]).find(
                      (key) => key !== action && sameKey(shortcuts[key], code)
                    );
                    return {
                      value: code,
                      label: (
                        <span className="flex items-center justify-between gap-4">
                          <span>{keyCodeToDisplayName(code)}</span>
                          {owner && <span className="text-xs text-gray-400">{t(owner)}</span>}
                        </span>
                      ),
                    };
                  })}
                  labelRender={({ value: code }) => keyCodeToDisplayName(String(code))}
                />
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300/90">
          <strong>{t("tip")}:</strong> {t("shortcutKeysApplyOnClose")}
        </p>
      </div>
    </div>
  );
};

export default Settings;
