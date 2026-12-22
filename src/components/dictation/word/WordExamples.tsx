import { useState } from "react";
import { PlayCircleOutlined } from "@ant-design/icons";
import { Modal } from "antd";
import ClipPlayer from "../video/ClipPlayer";
import { useTranslation } from "react-i18next";
import { guideTime } from "@/utils/studyGuide";
import type { WordSource } from "@/utils/type";

export default function WordExamples({ sources }: { sources: WordSource[] }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState<WordSource | null>(null);
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <details className="mt-2 cursor-auto border-t border-gray-100 pt-2 text-xs dark:border-gray-700">
        <summary className="cursor-pointer font-medium text-purple-700 dark:text-purple-300">
          {t("guideExamples", { count: sources.length })}
        </summary>
        {sources.map((line, i) => (
          <div key={i} className="mt-2 space-y-1 rounded-lg bg-gray-50 p-2 text-gray-700 dark:bg-gray-900 dark:text-gray-200">
            <div className="flex items-center justify-between gap-2 text-xs">
              <strong>{t(line.saved ? "guideSaved" : "guideOther")}</strong>
              {line.start != null && line.end != null && (
                <button
                  type="button"
                  onClick={() => setPlaying(line)}
                  className="inline-flex items-center gap-1 text-purple-700 hover:underline dark:text-purple-300"
                >
                  <PlayCircleOutlined />{guideTime(line.start)}
                </button>
              )}
            </div>
            <p className="text-sm leading-relaxed">{line.example}</p>
            {line.meaning && <p>{line.word} · {line.meaning}</p>}
            {line.typed && <p className="break-words text-gray-500 dark:text-gray-400">{t("guideTyped")} · {line.typed}</p>}
            <p className="truncate text-gray-500 dark:text-gray-400" title={line.title}>{line.title}</p>
          </div>
        ))}
      </details>
      {playing && playing.start != null && playing.end != null && (
        <Modal open destroyOnHidden title={playing.title} onCancel={() => setPlaying(null)} footer={null}>
          <ClipPlayer
            videoId={playing.videoId}
            item={{ start: playing.start, end: playing.end, transcript: playing.example }}
          />
          <details className="mt-3">
            <summary className="cursor-pointer text-purple-700 dark:text-purple-300">{t("guideCheck")}</summary>
            <p className="mt-2 text-sm">{playing.example}</p>
            {playing.meaning && <p className="mt-1 text-sm">{playing.word} · {playing.meaning}</p>}
            {playing.typed && <p className="mt-1 text-sm text-gray-500">{t("guideTyped")} · {playing.typed}</p>}
          </details>
        </Modal>
      )}
    </div>
  );
}
