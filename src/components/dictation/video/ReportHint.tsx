import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChartBarIcon } from "@heroicons/react/24/outline";
import { api } from "@/api/api";
import { useOpenReports } from "@/hooks/useOpenReports";
import type { ReportCounter } from "@/utils/listeningTypes";
import { reportHint } from "@/utils/reportMetrics";

const REFRESH_MS = 20_000;

// What is still missing for the next listening report, next to the dictation. `answered` counts the sentences
// of this video on screen, so the first step moves at once; the rest follows the server.
export default function ReportHint({ channelId, videoId, answered }: { channelId: string; videoId: string; answered: number }) {
  const { t } = useTranslation();
  const openReports = useOpenReports();
  const [counter, setCounter] = useState<ReportCounter>();
  const loadedAt = useRef(0);
  useEffect(() => {
    let live = true;
    // The last answers are saved a moment after they appear
    const wait = loadedAt.current ? Math.max(2_500, loadedAt.current + REFRESH_MS - Date.now()) : 0;
    const timer = window.setTimeout(() => {
      loadedAt.current = Date.now();
      api.getReportCounter(channelId, videoId).then(({ data }) => { if (live) setCounter(data); })
        .catch(() => { /* Only a hint: dictation goes on without it */ });
    }, wait);
    return () => { live = false; window.clearTimeout(timer); };
  }, [channelId, videoId, answered]);

  const hint = counter && reportHint(counter, answered);
  if (!hint) return null;
  return (
    <button type="button" onClick={openReports}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-gray-600 transition-colors hover:text-indigo-700 dark:text-gray-300 dark:hover:text-indigo-300">
      <ChartBarIcon className="h-4 w-4 shrink-0" />{t("reportHint_" + hint.key, { count: hint.count })}
    </button>
  );
}
