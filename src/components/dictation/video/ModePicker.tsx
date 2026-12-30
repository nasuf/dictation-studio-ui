import { useState } from "react";
import { Popover } from "antd";
import { useTranslation } from "react-i18next";
import { DICTATION_MODES, type DictationMode } from "@/utils/dictationMode";
import type { AiQuota } from "@/utils/type";

// The videos left for meaning dictation: the number inside a ring that empties as they are used
function QuotaRing({ left, limit, selected }: { left: number; limit: number; selected: boolean }) {
  const tone = selected ? "stroke-white" : left === 0 ? "stroke-rose-500" : left <= Math.ceil(limit * 0.2) ? "stroke-amber-500" : "stroke-blue-500";
  return (
    <span aria-hidden className="relative grid h-[18px] w-[18px] flex-shrink-0 place-items-center text-[9px] font-semibold leading-none tabular-nums">
      <svg viewBox="0 0 20 20" className="absolute inset-0 -rotate-90">
        <circle cx="10" cy="10" r="9" fill="none" strokeWidth="1.5" className={selected ? "stroke-white/35" : "stroke-gray-300 dark:stroke-gray-600"} />
        {left > 0 && <circle cx="10" cy="10" r="9" fill="none" strokeWidth="1.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${(left / limit) * 100} 100`} className={tone} />}
      </svg>
      <span className={left === 0 && !selected ? "text-rose-600 dark:text-rose-400" : ""}>{left}</span>
    </span>
  );
}

export default function ModePicker({ mode, onChange, quota }: { mode: DictationMode; onChange: (mode: DictationMode) => void; quota: AiQuota | null }) {
  const { t } = useTranslation();
  // One explanation at a time, gone once a mode is picked: it would cover the answer box
  const [explained, setExplained] = useState<DictationMode | null>(null);
  const left = quota ? Math.max(0, quota.limit - quota.used) : 0;
  return (
    <div data-guide="semantic" className="glass inline-flex max-w-full rounded-full p-0.5" role="radiogroup">
      {DICTATION_MODES.map((key) => {
        // A ring marks the modes that use the allowance; they share one, so both show the same number
        const counted = key !== "words" && !!quota && quota.limit > 0;
        return (
          // Downwards: YouTube allows nothing over the player, which is right above
          <Popover key={key} title={t(`dictationMode_${key}`)}
            content={<p className="w-64 max-w-[80vw] text-sm leading-relaxed text-gray-700 dark:text-gray-200">{t(`modeText_${key}`)}</p>}
            open={explained === key}
            onOpenChange={(open) => setExplained((shown) => (open ? key : shown === key ? null : shown))}
            trigger={["hover", "focus"]} placement="bottom"
            mouseEnterDelay={0.25} align={{ overflow: { adjustX: true, adjustY: false, shiftX: true } }}>
            <button
              type="button"
              role="radio"
              aria-checked={mode === key}
              aria-label={counted ? `${t(`dictationMode_${key}`)}, ${t("semanticLeft", { left, limit: quota.limit })}` : undefined}
              onClick={() => { setExplained(null); onChange(key); }}
              className={`inline-flex items-center gap-1 py-1 rounded-full transition-colors ${counted ? "pl-2.5 pr-1.5" : "px-2.5"} ${
                mode === key
                  ? "bg-blue-500 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
              }`}
            >
              {t(`dictationMode_${key}`)}
              {counted && <QuotaRing left={left} limit={quota.limit} selected={mode === key} />}
            </button>
          </Popover>
        );
      })}
    </div>
  );
}
