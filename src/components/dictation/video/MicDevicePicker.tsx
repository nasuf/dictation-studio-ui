import React, { useCallback, useEffect, useState } from "react";
import { Dropdown } from "antd";
import { CheckOutlined, DownOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { getMicrophoneDevice, setMicrophoneDevice } from "@/utils/microphone";

// Chrome lists these aliases of a real device: "default" is what the system picks (an iPhone that
// connects takes it over), "communications" the Windows call device
const ALIASES = new Set(["default", "communications"]);

const listInputs = async () =>
  (await navigator.mediaDevices.enumerateDevices()).filter(
    (d) => d.kind === "audioinput" && d.deviceId && !ALIASES.has(d.deviceId)
  );

// Which microphone voice input records from: the system default, or one the user picks (kept in
// this browser). Browsers name the devices only once the page may use the microphone, so opening
// the menu asks for that first.
const MicDevicePicker: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const { t } = useTranslation();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selected, setSelected] = useState(getMicrophoneDevice);

  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    setDevices(await listInputs().catch(() => []));
  }, []);

  useEffect(() => {
    refresh();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
  }, [refresh]);

  const onOpen = async (open: boolean) => {
    if (!open) return;
    let inputs = await listInputs().catch(() => []);
    if (inputs.length && inputs.every((d) => !d.label)) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        inputs = await listInputs();
      } catch {
        // Not allowed: the devices stay unnamed
      }
    }
    setDevices(inputs);
  };

  const pick = (deviceId: string) => {
    setMicrophoneDevice(deviceId);
    setSelected(deviceId);
  };

  // A picked device that is gone records from the default (utils/microphone.ts)
  const current = devices.find((d) => d.deviceId === selected);
  const nameOf = (device: MediaDeviceInfo, i: number) => device.label || t("voiceInputDeviceUnnamed", { n: i + 1 });
  const options = [
    { key: "", label: t("voiceInputDeviceDefault") },
    ...devices.map((device, i) => ({ key: device.deviceId, label: nameOf(device, i) })),
  ];
  const shown = current ? current.deviceId : "";

  return (
    <Dropdown
      trigger={["click"]}
      placement="topLeft"
      rootClassName="rail-dropdown"
      disabled={disabled}
      onOpenChange={onOpen}
      menu={{
        selectedKeys: [shown],
        onClick: ({ key }) => pick(key),
        items: [
          { key: "title", type: "group", label: t("voiceInputDevice") },
          ...options.map((option) => ({
            key: option.key,
            label: (
              <span className="flex items-center justify-between gap-6 max-w-[280px]">
                <span className="truncate">{option.label}</span>
                {shown === option.key && <CheckOutlined className="text-indigo-500" />}
              </span>
            ),
          })),
        ],
      }}
    >
      <button
        type="button"
        title={`${t("voiceInputDevice")}: ${current ? nameOf(current, devices.indexOf(current)) : t("voiceInputDeviceDefault")}`}
        className="flex-shrink-0 -ml-2 w-5 h-9 flex items-center justify-center rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <DownOutlined className="text-[10px]" />
      </button>
    </Dropdown>
  );
};

export default MicDevicePicker;
