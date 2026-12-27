import { Dropdown } from "antd";
import { CheckOutlined, DownOutlined, GlobalOutlined } from "@ant-design/icons";
import { useLanguageToggle } from "@/hooks/useLanguageToggle";
import { UI_LANGUAGE_NAMES } from "@/utils/uiLanguage";

// The interface language on pages without the rail. Names are in their own language, so anyone finds theirs.
export default function LanguageMenu({ className = "" }: { className?: string }) {
  const { chooseLanguage, currentLanguage } = useLanguageToggle();
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      rootClassName="rail-dropdown"
      menu={{
        selectedKeys: [currentLanguage],
        onClick: ({ key }) => chooseLanguage(key),
        items: Object.entries(UI_LANGUAGE_NAMES).map(([key, name]) => ({
          key,
          label: (
            <span className="flex items-center justify-between gap-6">
              {name}
              {currentLanguage === key && <CheckOutlined className="text-indigo-500" />}
            </span>
          ),
        })),
      }}
    >
      <button type="button" className={`glass-btn inline-flex items-center !gap-2 !px-3 !py-1.5 !text-sm ${className}`}>
        <GlobalOutlined />
        {UI_LANGUAGE_NAMES[currentLanguage]}
        <DownOutlined className="text-[10px] opacity-60" />
      </button>
    </Dropdown>
  );
}
