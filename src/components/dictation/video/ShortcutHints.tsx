import React from "react";
import { useTranslation } from "react-i18next";
import type { ShortcutKeys } from "@/utils/type";
import { keyCodeToDisplayName } from "@/utils/shortcutKeys";

export const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="px-1.5 py-0.5 rounded border border-gray-300 border-b-2 bg-white text-[11px] font-sans font-medium text-gray-600 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-300">
    {children}
  </kbd>
);

const HINTS = [["repeat", "composerRepeat"], ["next", "composerSubmit"], ["prev", "composerPrev"]] as const;

// The keys that run a dictation. They stand above the answer box, where a low window doesn't cut them off.
export default function ShortcutHints({ shortcuts }: { shortcuts: ShortcutKeys }) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 [@media(max-height:779px)]:gap-x-2 text-xs text-gray-600 dark:text-gray-300">
      {HINTS.map(([action, label]) => (
        <li key={action} className="inline-flex items-center gap-1 whitespace-nowrap">
          <Kbd>{keyCodeToDisplayName(shortcuts[action])}</Kbd>
          {t(label)}
        </li>
      ))}
    </ul>
  );
}
