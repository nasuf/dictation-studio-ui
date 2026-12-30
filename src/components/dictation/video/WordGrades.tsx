import React from "react";
import { Tag } from "antd";
import { useTranslation } from "react-i18next";
import type { gradeAnswer } from "@/utils/grading";
import { GRADE_HIGHLIGHT, GRADE_TEXT } from "@/utils/gradeStyles";

// A sentence written word for word: the original with each word's result, and what the learner typed
export const WordGrades: React.FC<{ grades: ReturnType<typeof gradeAnswer> }> = ({ grades }) => {
  const { t } = useTranslation();
  return (
    <>
      <p className="flex flex-wrap gap-1 text-gray-800 dark:text-gray-200 mb-2">
        {grades.transcriptResult.map((word, i) => (
          <span key={i} className={`${GRADE_HIGHLIGHT[word.status]} inline-flex items-center align-middle px-1 py-0.5 rounded leading-snug`}>
            {word.word}
          </span>
        ))}
      </p>
      <p className="text-gray-600 dark:text-gray-400 text-sm mt-2">
        <Tag color="blue">{t("yourInput")}</Tag>{" "}
        {grades.originalInputResult.map((word, i) => (
          <React.Fragment key={i}>
            <span className={GRADE_TEXT[word.status]}>{word.word}</span>{" "}
          </React.Fragment>
        ))}
      </p>
    </>
  );
};
