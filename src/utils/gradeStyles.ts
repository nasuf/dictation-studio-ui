import type { GradeStatus } from "./grading";

// The learner's own words, coloured by how each was graded
export const GRADE_TEXT: Record<GradeStatus, string> = {
  correct: "text-green-600 dark:text-green-400",
  near: "text-yellow-600 dark:text-yellow-400",
  missing: "text-red-600 dark:text-red-400",
  extra: "text-red-600 dark:text-red-400 line-through",
};

// The original, word by word
export const GRADE_HIGHLIGHT: Record<GradeStatus, string> = {
  correct: "bg-green-200 dark:bg-green-700",
  near: "bg-yellow-200 dark:bg-yellow-600",
  missing: "bg-red-200 dark:bg-red-700",
  extra: "bg-red-200 dark:bg-red-700",
};
