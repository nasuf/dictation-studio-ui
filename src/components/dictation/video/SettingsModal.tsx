import React, { useEffect, useRef, useState } from "react";
import { Modal, message } from "antd";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { setDictationShortcutKeys, updateDictationConfig } from "@/redux/userSlice";
import { ShortcutKeys } from "@/utils/type";
import type { AfterMistake } from "@/utils/afterMistake";
import Settings from "./Settings";

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  playbackSpeed: number;
  autoRepeat: number;
  onMistake: AfterMistake;
  shortcuts: ShortcutKeys;
  handleSpeedChange: (newSpeed: number) => void;
  handleAutoRepeatChange: (value: number) => void;
  onShowGuide: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  playbackSpeed,
  autoRepeat,
  onMistake,
  shortcuts,
  handleSpeedChange,
  handleAutoRepeatChange,
  onShowGuide,
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  // Speed and repeat apply at once, so they can be heard. Shortcuts are a draft until the
  // modal closes, so a key picked here does nothing in the player until then.
  const [draftShortcuts, setDraftShortcuts] = useState(shortcuts);
  // What the settings were when the modal opened; closing saves only if something changed
  const openedWith = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setDraftShortcuts(shortcuts);
    openedWith.current = JSON.stringify({ playbackSpeed, autoRepeat, onMistake, shortcuts });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleModalClose = async () => {
    onClose();
    if (openedWith.current === JSON.stringify({ playbackSpeed, autoRepeat, onMistake, shortcuts: draftShortcuts })) return;
    dispatch(setDictationShortcutKeys(draftShortcuts));
    try {
      await api.saveUserConfig({
        dictation_config: {
          playback_speed: playbackSpeed, auto_repeat: autoRepeat, after_mistake: onMistake, shortcuts: draftShortcuts,
        },
      });
      message.success(t("dictationConfigUpdated"));
    } catch {
      message.error(t("dictationConfigUpdateFailed"));
    }
  };

  return (
    <Modal
      title={
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          {t("playerSettings") || "Player Settings"}
        </div>
      }
      open={visible}
      onCancel={handleModalClose}
      footer={null}
      width={480}
      destroyOnHidden
      className="settings-modal"
    >
      <Settings
        playbackSpeed={playbackSpeed}
        autoRepeat={autoRepeat}
        shortcuts={draftShortcuts}
        handleSpeedChange={handleSpeedChange}
        handleAutoRepeatChange={handleAutoRepeatChange}
        onMistake={onMistake}
        onMistakeChange={(after_mistake) => dispatch(updateDictationConfig({ after_mistake }))}
        onShortcutsChange={setDraftShortcuts}
      />
      <button
        type="button"
        onClick={() => {
          void handleModalClose();
          onShowGuide();
        }}
        className="mt-6 text-sm text-indigo-700 hover:underline dark:text-indigo-300"
      >
        {t("guideAgain")}
      </button>
    </Modal>
  );
};

export default SettingsModal;
