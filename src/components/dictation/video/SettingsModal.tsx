import React, { useEffect, useRef } from "react";
import { Modal } from "antd";
import { useTranslation } from "react-i18next";
import { ShortcutKeys } from "@/utils/type";
import Settings from "./Settings";

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  playbackSpeed: number;
  autoRepeat: number;
  shortcuts: ShortcutKeys;
  handleSpeedChange: (newSpeed: number) => void;
  handleAutoRepeatChange: (value: number) => void;
  handleShortcutSet: (key: string) => void;
  handleShortcutKeyPress: (e: KeyboardEvent) => void;
  settingShortcut: string | null;
  onSave: () => Promise<void>;
  // The settings as they are now, read fresh when the modal closes
  getCurrent: () => unknown;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  playbackSpeed,
  autoRepeat,
  shortcuts,
  handleSpeedChange,
  handleAutoRepeatChange,
  handleShortcutSet,
  handleShortcutKeyPress,
  settingShortcut,
  onSave,
  getCurrent,
}) => {
  const { t } = useTranslation();
  // What the settings were when the modal opened; closing saves only if something changed
  const openedWith = useRef<string | null>(null);
  useEffect(() => {
    if (visible) openedWith.current = JSON.stringify(getCurrent());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const handleModalClose = async () => {
    onClose();
    if (openedWith.current !== JSON.stringify(getCurrent())) await onSave();
  };

  // Handle keyboard events for shortcut setting
  useEffect(() => {
    if (visible) {
      const handleKeyDown = (e: KeyboardEvent) => {
        handleShortcutKeyPress(e);
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [visible, handleShortcutKeyPress]);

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
        shortcuts={shortcuts}
        handleSpeedChange={handleSpeedChange}
        handleAutoRepeatChange={handleAutoRepeatChange}
        handleShortcutSet={handleShortcutSet}
        settingShortcut={settingShortcut}
      />
    </Modal>
  );
};

export default SettingsModal;