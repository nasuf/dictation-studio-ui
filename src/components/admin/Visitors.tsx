import { useEffect, useState } from "react";
import { Alert, Spin, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";

interface Steps {
  visits: number; newVisits: number; signups: number; opened: number; first: number; ten: number; returned: number;
}
export interface Funnel {
  // The first day visits were counted
  since: string | null;
  weeks: (Steps & { week: string })[];
  sources: (Steps & { source: string })[];
}

const OWN_SOURCES = ["direct", "invite", "articles", "other"];

// How many people came, from where, and how far the new accounts got. Totals only.
export default function Visitors() {
  const { t } = useTranslation();
  const [data, setData] = useState<Funnel>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.getFunnel().then((response) => setData(response.data)).catch(() => setFailed(true));
  }, []);
  if (failed) return <Alert type="error" className="m-6" message={t("visitorsFailed")} />;
  if (!data) return <div className="grid h-full place-items-center"><Spin size="large" /></div>;

  const { since } = data;
  // Visits weren't counted in the weeks before, or not in all of the week that has the first day
  const uncounted = (row: Steps & { week?: string }) => !!row.week && (!since || row.week < since);
  const visits = (value: number, row: Steps) => <span className="tabular-nums">{!value && uncounted(row) ? "–" : value}</span>;
  const step = (value: number, before: number) => (
    <span className="tabular-nums">
      {value}
      {before > 0 && value <= before && <span className="ml-1.5 text-xs text-gray-500 dark:text-gray-400">{Math.round((100 * value) / before)}%</span>}
    </span>
  );
  const steps: ColumnsType<Steps> = [
    { title: t("visitorsVisits"), align: "right", render: (_, row) => visits(row.visits, row) },
    { title: t("visitorsNew"), align: "right", render: (_, row) => visits(row.newVisits, row) },
    { title: t("visitorsSignups"), align: "right", render: (_, row) => step(row.signups, uncounted(row) ? 0 : row.newVisits) },
    { title: t("visitorsOpened"), align: "right", render: (_, row) => step(row.opened, row.signups) },
    { title: t("visitorsFirst"), align: "right", render: (_, row) => step(row.first, row.opened) },
    { title: t("visitorsTen"), align: "right", render: (_, row) => step(row.ten, row.first) },
    { title: t("visitorsReturned"), align: "right", render: (_, row) => step(row.returned, row.signups) },
  ];
  return (
    <div className="custom-scrollbar h-full space-y-6 overflow-y-auto p-6 text-gray-900 dark:text-white">
      <header className="max-w-3xl">
        <h1 className="text-2xl font-semibold">{t("visitors")}</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t("visitorsNote")}</p>
        <p className="mt-1 text-sm">{since ? t("visitorsSince", { date: since }) : t("visitorsNone")}</p>
      </header>
      <Table<Funnel["weeks"][number]> rowKey="week" size="small" pagination={false} scroll={{ x: true }} dataSource={data.weeks}
        columns={[{ title: t("listeningEffectWeek"), dataIndex: "week" }, ...(steps as ColumnsType<Funnel["weeks"][number]>)]} />
      <Table<Funnel["sources"][number]> rowKey="source" size="small" pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: true }} dataSource={data.sources}
        columns={[
          { title: t("visitorsSource"), render: (_, { source }) =>
            !source ? t("visitorsSource_unknown") : OWN_SOURCES.includes(source) ? t("visitorsSource_" + source) : source },
          ...(steps as ColumnsType<Funnel["sources"][number]>),
        ]} />
    </div>
  );
}
