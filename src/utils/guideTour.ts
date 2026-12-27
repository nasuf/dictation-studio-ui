// The second half of the guide: the main features, after the first sentence is done. Each one is found on the
// page by its data-guide mark, and left out when it isn't there (a feature of another plan, a hidden rail).
export const TOUR = [
  // What the finished sentence and the video offer
  "sentence", "overview", "vocabulary",
  // Other ways to practise
  "semantic", "joint", "voice", "secondListen",
  // Afterwards
  "summary", "settings",
  // The rail
  "words", "reports",
] as const;
export type TourStop = typeof TOUR[number];

// The word collection and the progress page stand together in the rail and share a stop
const MARKS: Partial<Record<TourStop, string[]>> = { words: ["rail-word", "rail-progress"], reports: ["rail-reports"] };
export const marksOf = (stop: TourStop) => MARKS[stop] ?? [stop];

export const tourStops = (present: (mark: string) => boolean): TourStop[] =>
  TOUR.filter((stop) => stop === "sentence" || marksOf(stop).some(present));
