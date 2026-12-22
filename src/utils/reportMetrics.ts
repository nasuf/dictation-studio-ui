import type { Ability, ListeningOverview, Trend } from "./listeningTypes.ts";

// Milestones are per listening language, not the language of the written coaching.
export function reportLanguages(overview: ListeningOverview) {
  const recent = [...overview.history].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const progress = [...overview.languages].sort((a, b) =>
    b.videos - a.videos || (b.practiceSentences ?? b.sentences) - (a.practiceSentences ?? a.sentences));
  return [...new Set([
    ...recent.map((report) => report.language),
    ...overview.pending, ...overview.failed, ...progress.map((row) => row.language),
  ])];
}

export function reportProgress(overview: ListeningOverview, language: string) {
  const row = overview.languages.find((l) => l.language === language);
  const videos = row?.videos ?? 0;
  const sentences = row?.sentences ?? 0;
  const target = row?.next ?? overview.interval;
  const first = !overview.history.some((h) => h.language === language);
  const left = Math.max(0, target - videos);
  const sentencesLeft = first ? Math.max(0, overview.minSentences - sentences) : 0;
  return {
    target, videos, sentences, first, left, sentencesLeft,
    // Progress in the current interval. Do not roll back to 0 when a report is being written.
    filled: Math.max(0, Math.min(overview.interval, overview.interval - left)),
  };
}

const groups = {
  details: ["numbers", "time", "negation", "direction", "degree", "relations", "entities"],
  form: ["functionWords", "wordEndings", "contractions", "nearMisses", "longWords", "fastSentences"],
  semantic: ["main_idea", "details", "accuracy"],
};

export function abilityGroups(abilities: Ability[]) {
  const byKey = new Map(abilities.map((item) => [item.key, item]));
  return Object.entries(groups).map(([key, fields]) => ({
    key,
    axes: fields.flatMap((name) => {
      const axis = byKey.get(name);
      return axis ? [axis] : [];
    }),
  })).filter(({ axes }) => axes.length);
}

export const percent = (n?: number | null) => n == null ? "–" : Math.round(n) + "%";

export const reportLocale = (language: string) => language === "zhTraditional" ? "zh-TW" : language;

export function reportDate(date: string, language: string, compact = false) {
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return "–";
  return new Intl.DateTimeFormat(reportLocale(language), {
    ...(!compact && { year: "numeric" }), month: "short", day: "numeric", timeZone: "UTC",
  }).format(d);
}

const dayMs = 86_400_000;
const day = (date: string) => Date.parse(date.slice(0, 10) + "T00:00:00Z");

// Keep calendar spacing even if a date is missing. A zero is a real observation.
export function trendWindow(points: Trend[], days: number, until: string) {
  const end = day(until);
  const start = end - (days - 1) * dayMs;
  const rows = points
    .map((item) => ({ ...item, offset: (day(item.date) - start) / dayMs }))
    .filter((row) => row.offset >= 0 && row.offset < days &&
      (row.accuracy != null || row.review != null || row.semantic != null))
    .sort((a, b) => a.offset - b.offset);
  const dateAt = (offset: number) => new Date(start + offset * dayMs).toISOString().slice(0, 10);
  return { rows, dateAt };
}

export function nearestObservation<T extends { offset: number }>(rows: T[], offset: number) {
  return rows.reduce<T | undefined>((best, row) =>
    !best || Math.abs(row.offset - offset) < Math.abs(best.offset - offset) ? row : best, undefined);
}
