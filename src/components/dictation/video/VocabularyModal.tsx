import React, { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Empty, Modal, Tag, message } from "antd";
import { BookOutlined, LockOutlined, PlayCircleOutlined, RobotOutlined } from "@ant-design/icons";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { api } from "@/api/api";
import { setMissedWords } from "@/redux/userSlice";
import { GlossaryEntry } from "@/utils/type";
import { VocabularyContext } from "./VideoMain";
import { UpgradeLink } from "./InsightsPanel";

// Grammatical words carry no vocabulary value, so they never show up as missed
const FUNCTION_WORDS = new Set(
  (
    "a an the this that these those i you he she it we they me him her us them my your his its our their " +
    "am is are was were be been being do does did done have has had having will would shall should can " +
    "could may might must and or but so because if then than as of to in on at by for with from into " +
    "about over under again not no nor very too just only also there here what which who whom whose when " +
    "where why how all any both each few more most other some such own same s t don isn aren wasn weren " +
    "one two three four five six seven eight nine ten"
  ).split(" ")
);

const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, "").replace(/^['-]+|['-]+$/g, "");

interface Entry {
  word: string;
  meaning: string;
  ipa?: string;
  reading?: string;
  pos?: string;
  // The subtitle this word came from, if known
  sentence?: number;
  key: boolean;
  missed: boolean;
}

type Filter = "all" | "key" | "missed";

// Collect the video's vocabulary from the sentences the user has already dictated: jumping to a
// sentence that is still blurred would tell them nothing, and a word from a sentence they have
// not reached would give the answer away.
const collect = ({ insights, sentences }: VocabularyContext): Entry[] => {
  const answered = (index: number | undefined) => index !== undefined && !!sentences[index]?.answered;
  const missed = new Set<string>();
  sentences.forEach((sentence) => sentence.missed.forEach((word) => missed.add(bare(word))));
  const entries = new Map<string, Entry>();
  const add = (entry: Omit<Entry, "missed">) => {
    const id = bare(entry.word);
    if (!id) return;
    const existing = entries.get(id);
    if (existing) {
      // Keep the richer record, and the sentence we can play
      existing.key = existing.key || entry.key;
      if (!existing.ipa) existing.ipa = entry.ipa;
      if (!existing.reading) existing.reading = entry.reading;
      if (!existing.pos) existing.pos = entry.pos;
      if (existing.sentence === undefined) existing.sentence = entry.sentence;
      return;
    }
    entries.set(id, { ...entry, missed: missed.has(id) });
  };
  // A key word for the whole video belongs to the first dictated sentence that contains it
  const sentenceOf = (word: string) => {
    const id = bare(word);
    const index = sentences.findIndex(
      (sentence) =>
        sentence.answered && sentence.transcript.toLowerCase().split(/\s+/).some((token) => bare(token) === id)
    );
    return index === -1 ? undefined : index;
  };
  insights?.overview?.key_vocabulary?.forEach((v) => {
    const sentence = sentenceOf(v.word);
    if (sentence !== undefined) add({ word: v.word, meaning: v.meaning, key: true, sentence });
  });
  insights?.sentences?.forEach((sentence, index) => {
    if (!answered(index)) return;
    sentence?.words.forEach((w) =>
      add({ word: w.word, meaning: w.meaning, ipa: w.ipa, reading: w.reading, pos: w.pos, key: false, sentence: index })
    );
  });
  // Words the user missed that the AI didn't explain still belong in the list
  sentences.forEach((sentence, index) =>
    sentence.missed.forEach((word) => {
      if (!FUNCTION_WORDS.has(bare(word))) add({ word, meaning: "", key: false, sentence: index });
    })
  );
  const list = [...entries.values()];
  list.sort((a, b) => Number(b.key) - Number(a.key) || (a.sentence ?? 1e9) - (b.sentence ?? 1e9));
  return list;
};

interface Props {
  visible: boolean;
  onClose: () => void;
  videoMainRef: React.RefObject<{ getVocabulary: () => VocabularyContext }>;
}

// Every word worth learning in this video: the AI's key vocabulary and the words from the
// sentence analyses, with the ones the user's own answers missed marked. Words can be ticked
// and saved to the notebook.
const VocabularyModal: React.FC<Props> = ({ visible, onClose, videoMainRef }) => {
  const { t } = useTranslation();
  const explanationLanguage = useExplanationLanguage();
  const dispatch = useDispatch();
  const reduceMotion = useReducedMotion();
  const [filter, setFilter] = useState<Filter>("key");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const context = useMemo(
    () => (visible ? videoMainRef.current?.getVocabulary() ?? null : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible]
  );
  const entries = useMemo(() => (context ? collect(context) : []), [context]);

  // Words the user missed that the AI never explained here: look them up in the glossary, which
  // covers every word explained anywhere in the library.
  const [glossary, setGlossary] = useState<Record<string, GlossaryEntry>>({});
  const [lockedWords, setLockedWords] = useState<string[]>([]);
  const unexplained = entries.filter((entry) => !entry.meaning).map((entry) => entry.word);
  const missingKey = unexplained.join(" ");
  useEffect(() => {
    if (!visible || !missingKey) return;
    let cancelled = false;
    api
      .getWordGlossary(missingKey.split(" "))
      .then((response) => {
        if (cancelled) return;
        setGlossary(response.data.entries ?? {});
        setLockedWords(response.data.locked ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [visible, missingKey, explanationLanguage]);
  const explain = (entry: Entry) => {
    if (entry.meaning) return entry;
    const found = glossary[entry.word];
    if (!found) return entry;
    return { ...entry, meaning: found.meaning, ipa: entry.ipa ?? found.ipa, pos: entry.pos ?? found.pos };
  };
  const answered = context?.sentences.some((sentence) => sentence.answered) ?? false;
  const locked = !!context?.insights && !context.insights.access?.full;
  const missedCount = entries.filter((e) => e.missed).length;
  const keyCount = entries.filter((e) => e.key).length;

  const shown = entries
    .filter((entry) => (filter === "key" ? entry.key : filter === "missed" ? entry.missed : true))
    .map(explain);
  const allSelected = shown.length > 0 && shown.every((entry) => selected.includes(entry.word));

  const save = async () => {
    setSaving(true);
    try {
      const response = await api.saveMissedWords(selected);
      if (response.data?.structured_missed_words) {
        dispatch(setMissedWords(response.data.structured_missed_words));
      }
      message.success(t("vocabularySaved", { count: selected.length }));
      setSelected([]);
      onClose();
    } catch (error) {
      message.error(t("missedWordsSaveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const difficulty = context?.insights?.overview?.difficulty;
  const level = difficulty?.cefr || difficulty?.jlpt;

  return (
    <Modal
      open={visible}
      onCancel={onClose}
      width={760}
      footer={null}
      destroyOnHidden
      title={
        <span className="flex items-center gap-2 flex-wrap pr-6">
          <BookOutlined className="text-purple-600 dark:text-purple-300" />
          <span>{t("videoVocabulary")}</span>
          {level && <Tag color="purple">{level}</Tag>}
          <span className="text-xs font-normal text-gray-500 dark:text-gray-400 truncate max-w-[18rem]">
            {context?.videoTitle}
          </span>
        </span>
      }
      styles={{ body: { paddingTop: 12 } }}
      className="dark:[&_.ant-modal-content]:bg-gray-800 dark:[&_.ant-modal-header]:bg-gray-800 dark:[&_.ant-modal-title]:text-white dark:[&_.ant-modal-close-x]:text-gray-300"
    >
      {entries.length === 0 ? (
        <Empty
          description={
            <span className="block max-w-md mx-auto">
              {!answered
                ? t("vocabularyNotStarted")
                : context?.insights
                ? t("vocabularyEmpty")
                : t("vocabularyUnavailable")}
            </span>
          }
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            {/* Glass segmented control: the selected pill slides between the options */}
            <div className="glass-segmented">
              {(
                [
                  { value: "all", label: t("vocabularyAll", { count: entries.length }), disabled: false },
                  { value: "key", label: t("vocabularyKey", { count: keyCount }), disabled: false },
                  { value: "missed", label: t("vocabularyMissed", { count: missedCount }), disabled: !answered },
                ] as { value: Filter; label: string; disabled: boolean }[]
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={option.disabled}
                  onClick={() => setFilter(option.value)}
                  className="glass-segmented-item"
                  data-active={filter === option.value}
                >
                  {filter === option.value && (
                    <motion.span
                      layoutId="vocabulary-filter"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="glass-segmented-pill"
                    />
                  )}
                  <span className="relative">{option.label}</span>
                </button>
              ))}
            </div>
            <Checkbox
              checked={allSelected}
              onChange={(event) =>
                setSelected(event.target.checked ? [...new Set([...selected, ...shown.map((e) => e.word)])] : [])
              }
              className="dark:text-gray-200"
            >
              {t("selectAll")}
            </Checkbox>
          </div>

          <div className="max-h-[min(60vh,440px)] overflow-y-auto custom-scrollbar pr-1 space-y-2">
            <AnimatePresence initial={false}>
              {shown.map((entry) => (
                <motion.label
                  key={entry.word}
                  layout={!reduceMotion}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`flex gap-3 items-start rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                    selected.includes(entry.word)
                      ? "border-purple-400 bg-purple-50 dark:border-purple-500 dark:bg-purple-900/30"
                      : "border-gray-200 bg-white hover:border-purple-300 dark:border-gray-700 dark:bg-gray-900/40 dark:hover:border-purple-700"
                  }`}
                >
                  <Checkbox
                    checked={selected.includes(entry.word)}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? [...selected, entry.word]
                          : selected.filter((word) => word !== entry.word)
                      )
                    }
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900 dark:text-gray-100">{entry.word}</span>
                      {(entry.ipa || entry.reading) && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">{entry.ipa || entry.reading}</span>
                      )}
                      {entry.pos && <span className="text-xs text-gray-500 dark:text-gray-400">{entry.pos}</span>}
                      {entry.key && (
                        <Tag color="purple" className="m-0">
                          {t("vocabularyKeyTag")}
                        </Tag>
                      )}
                      {entry.missed && (
                        <Tag color="red" className="m-0">
                          {t("vocabularyMissedTag")}
                        </Tag>
                      )}
                    </div>
                    {entry.meaning ? (
                      <p className="mt-0.5 text-sm text-gray-700 dark:text-gray-300">{entry.meaning}</p>
                    ) : lockedWords.includes(entry.word) ? (
                      <p className="mt-0.5 text-sm text-gray-400 dark:text-gray-500">
                        <LockOutlined className="mr-1" />
                        {t("vocabularyMeaningLocked")} <UpgradeLink />
                      </p>
                    ) : (
                      <p className="mt-0.5 text-sm text-gray-400 dark:text-gray-500">{t("vocabularyNoMeaning")}</p>
                    )}
                    {entry.sentence !== undefined && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.preventDefault();
                          context?.playSentence(entry.sentence!);
                          onClose();
                        }}
                        className="mt-1 flex items-start gap-1.5 text-left text-xs text-gray-500 hover:text-purple-600 dark:text-gray-400 dark:hover:text-purple-300 transition-colors"
                      >
                        <PlayCircleOutlined className="mt-0.5 flex-shrink-0" />
                        <span className="line-clamp-2">{context!.sentences[entry.sentence!].transcript}</span>
                      </button>
                    )}
                  </div>
                </motion.label>
              ))}
            </AnimatePresence>
            {shown.length === 0 && <Empty description={t("vocabularyNoneInFilter")} />}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap mt-4">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {locked ? (
                <>
                  <LockOutlined className="mr-1" />
                  {t("vocabularyTrial")} <UpgradeLink />
                </>
              ) : (
                <>
                  <RobotOutlined className="mr-1" />
                  {t("vocabularyFromAi")}
                </>
              )}
            </span>
            <span className="flex items-center gap-2">
              <Button onClick={onClose} className="dark:bg-gray-700 dark:text-white dark:border-gray-600">
                {t("cancel")}
              </Button>
              <Button type="primary" disabled={!selected.length} loading={saving} onClick={save}>
                {t("vocabularySave", { count: selected.length })}
              </Button>
            </span>
          </div>
        </>
      )}
    </Modal>
  );
};

export default VocabularyModal;
