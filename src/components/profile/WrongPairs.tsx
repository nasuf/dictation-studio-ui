import { SpeakerWaveIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import type { Evidence, WrongPair } from "@/utils/listeningTypes";

// What the learner wrote, and what it should have been. Each one plays its sentence.
export default function WrongPairs({ pairs, open, busy }: {
  pairs: WrongPair[];
  open: (evidence: Evidence) => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-2">
      {pairs.map((pair, i) => (
        <li key={i} className="min-w-0">
          <button type="button" disabled={busy} onClick={() => open(pair)} title={t("reportPairPlay")}
            className="inline-flex max-w-full flex-wrap items-center gap-x-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-sm hover:border-indigo-400 disabled:opacity-50 dark:border-white/15 dark:bg-white/5">
            {pair.typed ? <span className="break-words text-rose-700 line-through decoration-rose-400/70 dark:text-rose-300">{pair.typed}</span>
              : <span className="text-rose-700 dark:text-rose-300">{t("reportPairMissing")}</span>}
            <span aria-hidden>→</span>
            <strong className="break-words font-semibold text-teal-800 dark:text-teal-300">{pair.word}</strong>
            <SpeakerWaveIcon className="h-4 w-4 shrink-0 text-slate-500" />
          </button>
        </li>
      ))}
    </ul>
  );
}
