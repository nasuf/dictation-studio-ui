import type { Ability, AttemptMode, JointStats, ListeningOverview, PointCounts, ReportCounter, ReportMode, StageContent, StageReport, Trend } from "./listeningTypes.ts";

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
  // Sentences with a large part left out do not count towards the first report
  const sentences = row?.complete ?? row?.sentences ?? 0;
  const target = row?.next ?? overview.interval;
  const first = !overview.history.some((h) => h.language === language);
  const left = Math.max(0, target - videos);
  const sentencesLeft = first ? Math.max(0, overview.minSentences - sentences) : 0;
  // A first report may need fewer videos than the later ones
  const total = first ? Math.max(1, Math.min(target, overview.interval)) : overview.interval;
  return {
    videos, sentences, first, left, sentencesLeft, total,
    // New videos since the last report. Do not roll back to 0 when a report is being written.
    filled: Math.max(0, total - left),
  };
}

// How far the next report is, counting the sentences just answered in this video. Nothing for an account that
// cannot get another. here and sentences: what is still missing once the videos are counted, or in this one.
export function reportGoal(counter: ReportCounter, answered: number) {
  if (counter.locked) return null;
  const here = Math.max(counter.here, answered);
  // This video qualified since the server was asked
  const videos = counter.videos + Number(counter.here < counter.minPerVideo && here >= counter.minPerVideo);
  const left = Math.max(0, counter.next - videos);
  const total = Math.max(1, counter.first ? counter.next : Math.min(counter.next, REPORT_INTERVAL));
  return {
    first: counter.first, total, left, done: Math.max(0, total - left),
    here: Math.max(0, counter.minPerVideo - here),
    sentences: counter.first && !left ? Math.max(0, counter.minSentences - counter.complete) : 0,
  };
}
export type ReportGoal = NonNullable<ReturnType<typeof reportGoal>>;
/** What is left before the report, in words: arguments for t(). */
export const goalText = ({ first, left, sentences }: ReportGoal): [string, { count: number }] =>
  left ? [first ? "reportGoalVideos" : "reportGoalNext", { count: left }] : sentences ? ["reportGoalSentences", { count: sentences }] : ["reportGoalReady", { count: 0 }];
const REPORT_INTERVAL = 5;

const groups = {
  details: ["numbers", "time", "negation", "direction", "degree", "relations", "entities"],
  form: ["functionWords", "wordEndings", "contractions", "nearMisses", "longWords", "fastSentences"],
  semantic: ["main_idea", "details", "accuracy"],
};

export function abilityGroups(abilities: Ability[]) {
  // The same key (for example "numbers") can describe a spelling comparison or a
  // meaning point. Only the three semantic dimensions belong on the semantic radar.
  const byKey = new Map(abilities
    .filter((item) => item.mode !== "semantic" || groups.semantic.includes(item.key))
    .map((item) => [item.key, item]));
  const charts = Object.entries(groups).map(([key, fields]) => ({
    key,
    axes: fields.flatMap((name) => {
      const axis = byKey.get(name);
      return axis ? [axis] : [];
    }),
  })).filter(({ axes }) => axes.length);
  const categories = abilities.filter((item) => item.mode === "semantic" && !groups.semantic.includes(item.key));
  if (categories.length >= 3) charts.push({ key: "semanticDetails", axes: categories });
  return charts;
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
export function trendWindow(points: Trend[], days: number, until: string, mode?: ReportMode) {
  const end = day(until);
  const start = end - (days - 1) * dayMs;
  const rows = points
    .map((item) => ({ ...item, offset: (day(item.date) - start) / dayMs }))
    .filter((row) => row.offset >= 0 && row.offset < days &&
      ((mode !== "semantic" && (row.accuracy != null || row.review != null)) ||
       (mode !== "words" && (row.semantic != null || row.semanticReview != null))))
    .sort((a, b) => a.offset - b.offset);
  const dateAt = (offset: number) => new Date(start + offset * dayMs).toISOString().slice(0, 10);
  return { rows, dateAt };
}

export function nearestObservation<T extends { offset: number }>(rows: T[], offset: number) {
  return rows.reduce<T | undefined>((best, row) =>
    !best || Math.abs(row.offset - offset) < Math.abs(best.offset - offset) ? row : best, undefined);
}

export const reportModes: ReportMode[] = ["words", "semantic", "combined"];
export const statuses: (keyof PointCounts)[] = ["covered", "partial", "missed", "wrong"];

export function skillKey(key: string, mode?: AttemptMode) {
  if (groups.semantic.includes(key)) return "semanticDimension_" + key;
  if (mode === "semantic" && ["cause", "contrast", "condition", "roles", "other"].includes(key)) return "reportTag_" + key;
  return "weakPoint_" + key;
}

export function reportMode(content: StageContent, selected?: ReportMode) {
  const available = reportModes.filter((name) => content.views?.[name]);
  const preferred = content.mode && available.includes(content.mode) ? content.mode : available[0];
  const mode = selected && available.includes(selected) ? selected : preferred;
  const view = mode && content.views?.[mode];
  return { available, preferred, mode, view };
}

export function completedPlan(report: StageReport, mode?: ReportMode) {
  if (!mode) return report.completedDays;
  return report.completedDaysByView?.[mode] ?? (mode === report.content.mode ? report.completedDays : []);
}

// Paired scores are comparable only on the very same previously unseen sentences.
// Two separate sets of first attempts, however large, do not meet this requirement.
export function comparablePairs(joint?: JointStats) {
  return !!joint && joint.count >= 5 && joint.wordScore != null && joint.semanticScore != null;
}

export function pointBreakdown(counts: PointCounts) {
  const total = statuses.reduce((n, key) => n + counts[key], 0);
  return statuses.map((key) => ({ key, value: counts[key], share: total ? 100 * counts[key] / total : null }));
}

export function evidenceExcerpt(original: string, cue?: string) {
  const normalize = (text: string) => text.trim().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  const full = normalize(original);
  const query = normalize(cue || "");
  if (!query) return { before: original };
  const at = full.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return { before: original };
  return { before: full.slice(0, at), cue: full.slice(at, at + query.length), after: full.slice(at + query.length) };
}
