import { useState } from "react";
import { Popover } from "antd";
import { PlaySquareOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { QuotaDots, UpgradeLink } from "./InsightsPanel";

// The free plan's videos: a small mark next to the title, explained on hover or focus (a tap does both). Not on click, which would close what hovering opened
export default function FreeVideos({ used, limit }: { used: number; limit: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const left = Math.max(0, limit - used);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={["hover", "focus"]}
      // Upwards only: YouTube allows nothing over the player, which is right below
      placement="topRight"
      align={{ overflow: { adjustX: true, adjustY: false, shiftY: true } }}
      content={
        <div className="w-[21rem] max-w-[80vw] space-y-1.5 text-sm text-gray-700 dark:text-gray-200">
          <p className="font-semibold text-gray-900 dark:text-white">{t("freeVideosLeft", { left, limit })}</p>
          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">{t("freeVideosThis")}</p>
          <div className="flex items-center justify-between gap-3 border-t border-gray-200 pt-1.5 text-xs text-gray-600 dark:border-white/10 dark:text-gray-300">
            {t("freeVideosUpgrade")}
            <UpgradeLink label={t("upgradeShort")} />
          </div>
        </div>
      }
    >
      <button type="button" aria-label={t("freeVideosLeft", { left, limit })}
        className="glass inline-flex h-6 flex-shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
        <PlaySquareOutlined />
        <QuotaDots used={used} limit={limit} />
      </button>
    </Popover>
  );
}
