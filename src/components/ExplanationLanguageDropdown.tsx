import React from "react";
import { Dropdown } from "antd";
import { CheckOutlined, DownOutlined } from "@ant-design/icons";
import { EXPLANATION_LANGUAGE_OPTIONS, ExplanationLanguage } from "@/hooks/useExplanationLanguage";

interface ExplanationLanguageDropdownProps {
  value: ExplanationLanguage;
  onChange: (value: ExplanationLanguage) => void;
  triggerClassName: string;
  placement?: "bottomLeft" | "bottomRight";
}

// The AI explanation language picker, in the same glass menu as the sidebar's interface-language dropdown
const ExplanationLanguageDropdown: React.FC<ExplanationLanguageDropdownProps> = ({
  value,
  onChange,
  triggerClassName,
  placement = "bottomRight",
}) => (
  <Dropdown
    trigger={["click"]}
    placement={placement}
    rootClassName="rail-dropdown"
    menu={{
      selectedKeys: [value],
      onClick: ({ key }) => onChange(key as ExplanationLanguage),
      items: EXPLANATION_LANGUAGE_OPTIONS.map((option) => ({
        key: option.value,
        label: (
          <span className="flex items-center justify-between gap-6">
            {option.label}
            {value === option.value && <CheckOutlined className="text-indigo-500" />}
          </span>
        ),
      })),
    }}
  >
    <button type="button" className={triggerClassName}>
      <span>{EXPLANATION_LANGUAGE_OPTIONS.find((option) => option.value === value)?.label}</span>
      <DownOutlined className="text-[10px] opacity-60" />
    </button>
  </Dropdown>
);

export default ExplanationLanguageDropdown;
