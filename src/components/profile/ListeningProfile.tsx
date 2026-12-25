import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChartBarIcon, ChevronDownIcon, PlayIcon } from "@heroicons/react/24/outline";
import { api } from "@/api/api";
import { LANGUAGES } from "@/utils/const";
import { firstAttemptDifference, practiceSkills, type CoachProfile, type ListeningStats } from "@/utils/pack";
import AiNotice from "@/components/AiNotice";

interface Props {
  onPractice: (minutes: number, skill?: string, language?: string, level?: number) => void;
  language?: string;
  level?: number;
  refresh?: number;
}

const PAGE_SIZE = 20;
const selectClass = "rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-800";
const muted = "text-xs leading-relaxed text-slate-600 dark:text-slate-400";
const action = "rounded-lg px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950";
const percent = (number: number | null) => number === null ? "–" : `${Math.round(number)}%`;

function AttemptStats({ stats, title }: { stats: ListeningStats; title: string }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-xl border border-slate-200/70 p-3 dark:border-slate-700">
      <header className="flex items-center justify-between flex-wrap gap-x-2">
        <h4 className="font-semibold">{title}</h4>
        <span className={muted}>{t("packVideoCount", { videos: stats.videos })}</span>
      </header>
      <div className="mt-1.5 flex items-baseline gap-x-2 flex-wrap">
        <span className="text-2xl font-bold tabular-nums">{percent(stats.accuracy)}</span>
        <span className={muted}>{t("packWordCount", { sentences: stats.sentences })}</span>
      </div>
      {stats.semantic.count > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-700">
          <p className={muted}>{t("packSemanticCount", { count: stats.semantic.count })}</p>
          <dl className="mt-1 space-y-1">
            {(["main_idea", "details", "accuracy"] as const).map((key) => (
              <div key={key} className="flex items-center gap-2 text-xs">
                <dt className="min-w-[4rem]">{t(`semanticDimension_${key}`)}</dt>
                <dd className="inline-flex items-center gap-1.5 flex-1">
                  <span aria-hidden="true" className="h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-700">
                    <span
                      className="block h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
                      style={{ width: percent(stats.semantic[key] ?? 0) }}
                    />
                  </span>
                  <span className="w-9 text-right tabular-nums">{percent(stats.semantic[key])}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function ReportHistory({ profile, offset, onPage }: {
  profile: CoachProfile;
  offset: number;
  onPage: (offset: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const more = profile.hasMore ?? profile.reports.length === PAGE_SIZE;
  const date = new Intl.DateTimeFormat(i18n.language === "zhTraditional" ? "zh-TW" : i18n.language, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <section className="mt-4 border-t border-slate-200/80 pt-3 dark:border-slate-700">
      <h4 className="text-sm font-semibold">{t("packReports")}</h4>
      <p className={muted}>{t(profile.full ? "packReportsNote" : "coachNoDebit")}</p>
      {profile.reports.length > 0 && <AiNotice className="mt-1" />}
      {!profile.reports.length && <p className="mt-3 text-sm">{t("packNoReports")}</p>}
      <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-700">
        {profile.reports.map((report) => (
          <details
            key={`${report.channelId}:${report.videoId}:${report.mode}:${report.createdAt}`}
            className="group text-sm"
          >
            <summary className="flex flex-wrap cursor-pointer items-center gap-2 py-2">
              <ChevronDownIcon aria-hidden="true" className="w-4 h-4 shrink-0 group-open:rotate-180" />
              <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {t(report.mode === "semantic" ? "dictationMode_semantic" : "dictationMode_words")}
              </span>
              <span className="flex-1 min-w-[8rem] break-words font-medium">{report.title || report.videoId}</span>
              <time className={muted} dateTime={report.createdAt}>{date.format(new Date(report.createdAt))}</time>
            </summary>
            <div
              className="pl-6 pb-3 space-y-2 leading-relaxed break-words"
              lang={report.language === "zhTraditional" ? "zh-Hant" : report.language}
            >
              <p>{report.summary}</p>
              {report.mode === "semantic" && (["strengths", "weaknesses"] as const).map((field) =>
                report[field]?.length ? (
                  <div key={field}>
                    <h5 className="font-medium">{t(field === "strengths" ? "semanticStrengths" : "semanticWeaknesses")}</h5>
                    <ul className="list-disc pl-5">
                      {report[field].map((point, i) => <li key={i}>{point}</li>)}
                    </ul>
                  </div>
                ) : null
              )}
              {report.coaching?.map(({ index, note }, item) => (
                <p key={item} className="border-l-2 border-indigo-300 pl-2 dark:border-indigo-500">
                  <span className="mr-1.5 font-medium text-indigo-700 dark:text-indigo-300">
                    {t("aiSentenceNumber", { number: index + 1 })}
                  </span>
                  {note}
                </p>
              ))}
              {report.tips?.length > 0 && (
                <div>
                  <h5 className="font-medium">{t("aiSummaryTips")}</h5>
                  <ul className="list-disc pl-5">
                    {report.tips.map((tip, i) => <li key={i}>{tip}</li>)}
                  </ul>
                </div>
              )}
              {report.encouragement && <p className="text-slate-600 dark:text-slate-300">{report.encouragement}</p>}
            </div>
          </details>
        ))}
      </div>
      {(offset > 0 || more) && (
        <div className="mt-2 flex justify-between">
          {offset > 0 && (
            <button type="button" className={action} onClick={() => onPage(offset - PAGE_SIZE)}>
              {t("packNewer")}
            </button>
          )}
          {more && (
            <button type="button" className={`${action} ml-auto`} onClick={() => onPage(offset + PAGE_SIZE)}>
              {t("packOlder")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function ProfilePanel({ onPractice, language: initialLanguage, level: initialLevel, refresh }: Props) {
  const { t } = useTranslation();
  const [days, setDays] = useState(30);
  const [language, setLanguage] = useState(initialLanguage === "all" ? undefined : initialLanguage);
  const [level, setLevel] = useState(initialLevel);
  const [offset, setOffset] = useState(0);
  const [skill, setSkill] = useState<string>();
  const [profile, setProfile] = useState<CoachProfile | null>(null);
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus("loading");
    api.getCoachProfile(days, language, level, offset)
      .then(({ data }) => {
        if (!current) return;
        setProfile(data);
        setStatus("ready");
      })
      .catch(() => current && setStatus("error"));
    return () => { current = false; };
  }, [days, language, level, offset, refresh, retry]);

  const difference = profile?.full ? firstAttemptDifference(profile.first, profile.previous) : null;
  const focus = profile?.full ? practiceSkills(profile.first) : [];
  const selected = focus.some(([key]) => key === skill) ? skill : undefined;
  const attempts = profile?.full && (profile.first.sentences > 0 || profile.review.sentences > 0);
  const hasResults = attempts || (profile?.full && (profile.first.semantic.count > 0 || profile.review.semantic.count > 0));

  return (
    <section
      aria-busy={status === "loading"}
      className="rounded-2xl bg-white/85 p-4 text-slate-900 shadow-sm dark:bg-slate-800/80 dark:text-slate-100"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold">
          <ChartBarIcon aria-hidden="true" className="h-5 w-5 text-indigo-600 dark:text-indigo-300" />
          {t("packProfileTitle")}
        </h3>
        {profile?.full && (
          <div className="flex flex-wrap gap-1.5">
            <select aria-label={t("packPeriod")} value={days} onChange={(e) => setDays(+e.target.value)} className={selectClass}>
              {[7, 30, 90].map((n) => <option key={n} value={n}>{t("packDays", { days: n })}</option>)}
            </select>
            <select
              aria-label={t("language")} value={language ?? ""}
              onChange={(e) => setLanguage(e.target.value || undefined)} className={selectClass}
            >
              <option value="">{t("allLanguages")}</option>
              {Object.entries(LANGUAGES).filter(([, code]) => code !== "all").map(([name, code]) => (
                <option key={code} value={code}>{t(name.toLowerCase())}</option>
              ))}
            </select>
            <select
              aria-label={t("difficulty")} value={level ?? ""}
              onChange={(e) => setLevel(e.target.value ? +e.target.value : undefined)} className={selectClass}
            >
              <option value="">{t("packLevels")}</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{t("difficultyLevel", { level: n })}</option>)}
            </select>
          </div>
        )}
      </header>
      {status === "error" ? (
        <div role="alert" className="mt-3 text-sm">
          {t("packProfileFailed")}
          <button type="button" className={action} onClick={() => setRetry((n) => n + 1)}>{t("aiSummaryRetry")}</button>
        </div>
      ) : status === "loading" || !profile ? (
        <div role="status" className="my-5 text-center text-sm">{t("loading")}</div>
      ) : (
        <>
          {!profile.full ? (
            <p className="mt-3 text-sm leading-relaxed">
              {t("packProfileLocked")} <Link to="/profile/upgrade-plan" className={action}>{t("aiUpgrade")}</Link>
            </p>
          ) : !hasResults ? (
            <p className="mt-3 text-sm">{t("packNoStats")}</p>
          ) : (
            <>
              <p className={`mt-2 ${muted}`}>{t("packRecorded")}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <AttemptStats title={t("packFirst")} stats={profile.first} />
                <AttemptStats title={t("packReview")} stats={profile.review} />
              </div>
              {attempts && (
                <p className={`mt-2 ${muted}`}>
                  {difference === null ? t("packFew") : t("packPrevious", {
                    days,
                    sentences: profile.previous.sentences,
                    accuracy: profile.previous.accuracy,
                    delta: difference > 0 ? `+${difference}` : difference,
                  })}
                </p>
              )}
              {attempts && (
                <section className="mt-4 rounded-xl bg-indigo-50/70 p-3 dark:bg-indigo-950/50">
                  <h4 className="text-sm font-semibold">{t("packPractice")}</h4>
                  {focus.length > 0 && (
                    <>
                      <p className={muted}>{t("packSkillHint")}</p>
                      <div className="my-2 flex flex-wrap gap-1.5">
                        {["", ...focus.map(([key]) => key)].map((key) => {
                          const active = (selected ?? "") === key;
                          const metric = profile.first.skills[key];
                          return (
                            <button
                              key={key} type="button" aria-pressed={active}
                              className={`rounded-lg px-2 py-1.5 text-xs ${active
                                ? "bg-indigo-600 text-white" : "bg-white dark:bg-slate-800 hover:ring-1 hover:ring-indigo-400"}`}
                              onClick={() => setSkill(key || undefined)}
                            >
                              {key ? t(`weakPoint_${key}`) : t("packMixed")}
                              {metric && <span className="ml-1.5 tabular-nums">{metric.errors}/{metric.total}</span>}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <p className={muted}>{t("packDrillHint")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[5, 10, 15].map((minutes) => (
                      <button
                        key={minutes} type="button"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 hover:border-indigo-500 dark:border-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
                        onClick={() => onPractice(minutes, selected, language, level)}
                      >
                        <PlayIcon aria-hidden="true" className="h-4 w-4" />
                        {t("packStartPractice", { minutes })}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          <ReportHistory profile={profile} offset={offset} onPage={setOffset} />
        </>
      )}
    </section>
  );
}

// A change of the host video's language/level starts a fresh set of filters.
export default function ListeningProfile(props: Props) {
  return <ProfilePanel key={`${props.language}:${props.level}`} {...props} />;
}
