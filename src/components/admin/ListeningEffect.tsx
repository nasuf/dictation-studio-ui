import { useEffect, useState } from "react";
import { Alert, Spin, Table } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { DifferenceCause } from "@/utils/differenceCauses";

export interface ListeningAnalytics {
  weeks: {
    week: string; learners: number; answers: number; unfinished: number; plays: number | null;
    secondLearners: number; seconds: number; solved: number; improved: number;
  }[];
  drills: { cause: DifferenceCause; learners: number; before: number; beforeWith: number; after: number; afterWith: number }[];
  reports: { stage: string; reports: number; withAi: number }[];
}

const share = (part: number, total: number) => total ? `${Math.round((100 * part) / total)}% (${part}/${total})` : "–";

// Whether the second listen is used and helps, and what follows targeted practice. Totals only.
export default function ListeningEffect() {
  const { t } = useTranslation();
  const [data, setData] = useState<ListeningAnalytics>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.getListeningAnalytics().then((response) => setData(response.data)).catch(() => setFailed(true));
  }, []);
  if (failed) return <Alert type="error" className="m-6" message={t("packProfileFailed")} />;
  if (!data) return <div className="grid h-full place-items-center"><Spin size="large" /></div>;
  const total = data.reports.reduce((sum, row) => sum + row.reports, 0);
  const ai = data.reports.reduce((sum, row) => sum + row.withAi, 0);
  return (
    <div className="custom-scrollbar h-full space-y-6 overflow-y-auto p-6 text-gray-900 dark:text-white">
      <header>
        <h1 className="text-2xl font-semibold">{t("listeningEffect")}</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("listeningEffectNote")}</p>
        <p className="mt-1 text-sm">{t("listeningEffectReports", { total, ai })}</p>
      </header>
      <Table rowKey="week" size="small" pagination={false} scroll={{ x: true }} dataSource={data.weeks} columns={[
        { title: t("listeningEffectWeek"), dataIndex: "week" },
        { title: t("listeningEffectLearners"), dataIndex: "learners" },
        { title: t("listeningEffectAnswers"), dataIndex: "answers" },
        { title: t("listeningEffectUnfinished"), render: (_, row) => share(row.unfinished, row.answers) },
        { title: t("listeningEffectPlays"), render: (_, row) => row.plays ?? "–" },
        { title: t("listeningEffectSecond"), render: (_, row) => `${row.seconds} (${row.secondLearners})` },
        { title: t("listeningEffectSolved"), render: (_, row) => `${share(row.solved, row.seconds)} / ${share(row.improved, row.seconds)}` },
      ]} />
      <Table rowKey="cause" size="small" pagination={false} scroll={{ x: true }} dataSource={data.drills} columns={[
        { title: t("reportDiagnosis"), render: (_, row) => t("reportCause_" + row.cause) },
        { title: t("listeningEffectLearners"), dataIndex: "learners" },
        { title: t("listeningEffectBefore"), render: (_, row) => share(row.beforeWith, row.before) },
        { title: t("listeningEffectAfter"), render: (_, row) => share(row.afterWith, row.after) },
      ]} />
    </div>
  );
}
