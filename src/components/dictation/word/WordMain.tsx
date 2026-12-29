import { useState, useMemo, useEffect, useCallback } from "react";
import { Layout, Empty } from "antd";
import { SoundOutlined, DeleteOutlined, LockOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { ScrollableContainer } from "@/components/dictation/video/Widget";
import { LANGUAGES } from "@/utils/const";
import { api } from "@/api/api";
import { WordGlossary } from "@/utils/type";
import { ownEntries } from "@/utils/studyGuide";
import { useNavigate } from "react-router-dom";
import WordExamples from "./WordExamples";
import AiNotice from "@/components/AiNotice";
import { UpgradeLink } from "@/components/dictation/video/InsightsPanel";

const { Content } = Layout;

// Define language mapping between Content.tsx and WordMain.tsx
const LANGUAGE_MAPPING: Record<string, string> = {
  [LANGUAGES.All]: "all",
  [LANGUAGES.English]: "en",
  [LANGUAGES.Chinese]: "zh",
  [LANGUAGES.Japanese]: "ja",
  [LANGUAGES.Korean]: "ko",
  [LANGUAGES.German]: "de",
  [LANGUAGES.Spanish]: "es",
  [LANGUAGES.French]: "fr",
};

// Lists whose words can look like another language's: read them with the voice of their own
const SPEECH = [["ja", "ja-JP"], ["de", "de-DE"], ["es", "es-ES"], ["fr", "fr-FR"]] as const;

interface WordProps {
  style: React.CSSProperties;
  onEditingChange: (isEditing: boolean) => void;
  onWordsToDeleteChange: (words: Set<string>) => void;
  shouldReset?: boolean;
}

export const Word: React.FC<WordProps> = ({
  onEditingChange,
  onWordsToDeleteChange,
  shouldReset,
}) => {
  const { t } = useTranslation();
  const explanationLanguage = useExplanationLanguage();

  // 从Redux获取用户信息和结构化的missed_words数据
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const missedWords = userInfo?.missed_words;

  // 获取当前选择的语言
  const selectedLanguage = useSelector(
    (state: RootState) =>
      LANGUAGE_MAPPING[state.navigation.selectedLanguage] || "all"
  );

  const allWords = useMemo(
    () => [...new Set(Object.values(missedWords ?? {}).flat().filter((word) => typeof word === "string" && word))],
    [missedWords]
  );

  // A response may contain personal answers. Scope it to both the account and its exact request.
  const request = useMemo(() => ({ email: userInfo?.email, explanationLanguage, allWords }),
    [userInfo?.email, explanationLanguage, allWords]);
  const [result, setResult] = useState<{ request: typeof request; data?: WordGlossary }>();
  const glossary = result?.request === request ? result.data : undefined;
  const navigate = useNavigate();
  useEffect(() => {
    if (!request.email || request.allWords.length === 0) {
      setResult(undefined);
      return;
    }
    let cancelled = false;
    api.getWordGlossary(request.allWords, true).then(({ data }) => {
      if (!cancelled) {
        setResult({ request, data: { ...data, entries: ownEntries(data.entries), contexts: ownEntries(data.contexts) } });
      }
    }).catch(() => {
      if (!cancelled) setResult({ request });
    });
    return () => { cancelled = true; };
  }, [request]);

  const [wordsToDelete, setWordsToDelete] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (shouldReset) {
      setWordsToDelete(new Set());
    }
  }, [shouldReset]);

  // 获取基于选定语言的过滤后单词
  const getFilteredWords = useCallback(() => {
    if (selectedLanguage === "all") {
      return allWords;
    }

    // 如果选择了特定语言，返回该语言的单词
    if (missedWords?.[selectedLanguage]) {
      return missedWords[selectedLanguage];
    }

    // 如果没有该语言的单词，返回空数组
    return [];
  }, [allWords, missedWords, selectedLanguage]);

  const speakWord = useCallback((word: string, language?: string) => {
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(word);

      // Determine language for speech synthesis
      const charCode = word.charCodeAt(0);
      if (language) {
        utterance.lang = language;
      } else if (charCode >= 0x4e00 && charCode <= 0x9fff) {
        utterance.lang = "zh-CN"; // Chinese
      } else if (
        (charCode >= 0x3040 && charCode <= 0x309f) ||
        (charCode >= 0x30a0 && charCode <= 0x30ff)
      ) {
        utterance.lang = "ja-JP"; // Japanese
      } else if (charCode >= 0xac00 && charCode <= 0xd7a3) {
        utterance.lang = "ko-KR"; // Korean
      } else {
        utterance.lang = "en-US"; // Default to English
      }

      utterance.rate = 1.0;
      speechSynthesis.speak(utterance);
    } else {
      console.log("Text-to-speech not supported.");
    }
  }, []);

  const handleDeleteWord = (word: string) => {
    const newWordsToDelete = new Set(wordsToDelete);
    if (newWordsToDelete.has(word)) {
      newWordsToDelete.delete(word);
    } else {
      newWordsToDelete.add(word);
    }
    setWordsToDelete(newWordsToDelete);
    onWordsToDeleteChange(newWordsToDelete);
    onEditingChange(newWordsToDelete.size > 0);
  };

  const renderPreview = () => {
    const filteredWords = getFilteredWords();

    return (
      <ScrollableContainer className="h-full overflow-y-auto custom-scrollbar">
        <div className="w-full max-w-4xl mx-auto p-6">
          {filteredWords.length > 0 && (
            <div className="flex justify-between mb-4">
              <span className="text-gray-500 dark:text-gray-400">
                {t("totalWords")}: {filteredWords.length}
              </span>
              {glossary && !glossary.access.full && glossary.locked.length > 0 && (
                <span className="text-gray-500 dark:text-gray-400">
                  <LockOutlined className="mr-1" />
                  {t("aiGlossaryTrial", { limit: glossary.access.wordLimit })}{" "}
                  <a onClick={() => navigate("/profile/upgrade-plan")}>{t("aiUpgrade")}</a>
                </span>
              )}
            </div>
          )}

          {glossary && filteredWords.some((word) => glossary.entries[word]) && <AiNotice className="mb-3" />}
          {result?.request === request && !result.data && (
            <p role="alert" className="mb-3 text-sm text-amber-700 dark:text-amber-300">{t("guideGlossaryError")}</p>
          )}
          {filteredWords.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
              {filteredWords.map((word) => (
                <div
                  key={word}
                  className="group relative bg-white dark:bg-gray-800 rounded-lg shadow-md hover:shadow-lg transition-all duration-300 p-4 cursor-pointer"
                  onClick={() => speakWord(word, SPEECH.find(([code]) => missedWords?.[code]?.includes(word))?.[1])}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`
                      text-lg font-medium transition-colors duration-300
                      ${
                        wordsToDelete.has(word)
                          ? "text-gray-300 dark:text-gray-600"
                          : "text-gray-900 dark:text-white"
                      }
                    `}
                    >
                      {word}
                    </span>
                    <div className="flex items-center gap-2">
                      <SoundOutlined className="text-gray-400 dark:text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <DeleteOutlined
                        className="text-gray-400 dark:text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWord(word);
                        }}
                      />
                    </div>
                  </div>
                  {glossary?.entries[word] ? (
                    <div className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                      {(glossary.entries[word].ipa || glossary.entries[word].reading) && (
                        <span className="text-gray-400 dark:text-gray-500 mr-1">
                          {glossary.entries[word].ipa || glossary.entries[word].reading}
                        </span>
                      )}
                      {glossary.entries[word].pos && (
                        <span className="text-gray-400 dark:text-gray-500 mr-1">
                          {glossary.entries[word].pos}
                        </span>
                      )}
                      {!glossary.contexts?.[word]?.some((source) => source.saved) && (
                        <span className="mr-1.5 text-xs text-amber-700 dark:text-amber-300">{t("guideReference")}</span>
                      )}
                      {glossary.entries[word].meaning}
                      {glossary.entries[word].collocation && <p className="mt-1 text-xs font-medium">{glossary.entries[word].collocation}</p>}
                      {glossary.entries[word].contrast && <p className="mt-1 text-xs">{glossary.entries[word].contrast}</p>}
                    </div>
                  ) : (
                    glossary?.locked.includes(word) && (
                      <div className="mt-1 text-sm text-gray-400 dark:text-gray-500">
                        <LockOutlined className="mr-1" />
                        {t("aiGlossaryLocked")} <UpgradeLink />
                      </div>
                    )
                  )}
                  {!!glossary?.contexts?.[word]?.length && <WordExamples sources={glossary.contexts[word]} />}
                </div>
              ))}
            </div>
          ) : (
            <Empty
              description={
                selectedLanguage === "all"
                  ? t("noCollectedWords")
                  : t("noWordsInSelectedLanguage")
              }
              className="dark:text-gray-400"
            />
          )}
        </div>
      </ScrollableContainer>
    );
  };

  return (
    <Layout className="h-full bg-transparent">
      {allWords.length > 0 ? (
        <Content className="overflow-hidden bg-transparent bg-gradient-to-br from-gray-200 via-gray-100 to-white dark:bg-gradient-to-br dark:from-gray-900 dark:via-gray-800 dark:to-gray-700">
          {renderPreview()}
        </Content>
      ) : (
        <div className="flex justify-center items-center h-full w-full">
          <Empty
            description={
              !userInfo
                ? t("loginToViewWords")
                : selectedLanguage === "all"
                ? t("noCollectedWords")
                : t("noWordsInSelectedLanguage")
            }
            className="dark:text-gray-400"
          />
        </div>
      )}
    </Layout>
  );
};
