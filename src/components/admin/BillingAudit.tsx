import React, { useEffect, useState } from "react";
import { Checkbox, Drawer, Empty, Input, Select, Spin, Table, Tag, Timeline, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import type { AdminAuditEvent } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

// What happened to orders, subscriptions and memberships (GET /payment/admin/audit). An order opens as a timeline.

const PAGE_SIZE = 50;
const TRACE_SIZE = 200;
const CATEGORIES = ["order", "subscription", "membership", "webhook", "referral", "admin"];
const OUTCOME_COLORS: Record<AdminAuditEvent["outcome"], string> = {
  ok: "green",
  ignored: "default",
  refused: "orange",
  failed: "red",
};
const TIME_KEYS = new Set(["periodEnd", "expireTime", "beforeExpireTime"]);

// A renewal's order is named after the first order and its payment: they share one history
const firstOrderId = (id: string) => id.replace(/_PAY_.*$/, "");

const useEventName = () => {
  const { t } = useTranslation();
  return (event: string) => {
    if (event.startsWith("webhook.")) return t("auditMessage", { type: event.slice("webhook.".length) });
    if (event.startsWith("referral.")) {
      const name = event.slice("referral.".length);
      return t(`billingEvent_${name}`, { defaultValue: name });
    }
    return t(`auditEvent_${event.replace(/\./g, "_")}`, { defaultValue: event });
  };
};

const Details: React.FC<{ detail: AdminAuditEvent["detail"] }> = ({ detail }) => (
  <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
    {Object.entries(detail).map(([key, value]) => (
      <span key={key} className="break-all">
        <span className="text-slate-400">{key}</span>{" "}
        {TIME_KEYS.has(key) && typeof value === "number" ? formatTimestamp(value, "datetime") : String(value)}
      </span>
    ))}
  </span>
);

interface Props {
  emailLink: (email: string | null) => React.ReactNode;
  onTrace: (orderId: string) => void;
  reloadKey: number;
}

export const AuditTab: React.FC<Props> = ({ emailLink, onTrace, reloadKey }) => {
  const { t } = useTranslation();
  const eventName = useEventName();
  const [filter, setFilter] = useState<{ search?: string; category?: string; problems?: boolean }>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ events: AdminAuditEvent[]; total: number }>({ events: [], total: 0 });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getAdminAudit({ ...filter, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then((response) => !cancelled && setData(response.data))
      .catch(() => !cancelled && message.error(t("billingLoadFailed")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadKey, t]);

  const change = (part: typeof filter) => {
    setFilter((now) => ({ ...now, ...part }));
    setPage(1);
  };

  const columns: ColumnsType<AdminAuditEvent> = [
    { title: t("billingTime"), dataIndex: "time", render: (ms) => <span className="whitespace-nowrap">{formatTimestamp(ms, "datetime")}</span> },
    { title: t("billingEvent"), dataIndex: "event", render: (event) => <span title={event} className="font-medium">{eventName(event)}</span> },
    { title: t("auditOutcome"), dataIndex: "outcome", render: (o: AdminAuditEvent["outcome"]) => <Tag color={OUTCOME_COLORS[o]}>{t(`auditOutcome_${o}`)}</Tag> },
    { title: t("billingUser"), dataIndex: "email", render: (email) => emailLink(email) },
    {
      title: t("billingOrderId"),
      dataIndex: "orderId",
      render: (id) =>
        id ? (
          <button type="button" className="font-mono text-left text-indigo-600 hover:underline" onClick={() => onTrace(id)}>
            {id}
          </button>
        ) : (
          "-"
        ),
    },
    {
      title: t("billingSource"),
      dataIndex: "source",
      render: (source, row) => (
        <>
          <span title={source}>{t(`auditSource_${source}`, { defaultValue: source })}</span>
          {row.actor && <div className="text-gray-400">{t("auditActor", { actor: row.actor })}</div>}
        </>
      ),
    },
    { title: t("billingDetail"), dataIndex: "detail", width: 420, render: (detail) => <Details detail={detail} /> },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <Input.Search allowClear placeholder={t("auditSearch")} onSearch={(value) => change({ search: value.trim() || undefined })} className="max-w-sm" />
        <Select
          allowClear
          placeholder={t("auditCategory")}
          value={filter.category}
          onChange={(category) => change({ category })}
          className="w-44"
          options={CATEGORIES.map((value) => ({ value, label: t(`auditCategory_${value}`) }))}
        />
        <Checkbox checked={!!filter.problems} onChange={(e) => change({ problems: e.target.checked })}>
          {t("auditProblemsOnly")}
        </Checkbox>
      </div>
      <Table
        size="small"
        scroll={{ x: "max-content" }}
        className="[&_.ant-table-thead>tr>th]:text-xs [&_.ant-table-tbody>tr>td]:text-xs"
        rowKey="id"
        columns={columns}
        dataSource={data.events}
        loading={loading}
        pagination={{ current: page, pageSize: PAGE_SIZE, total: data.total, onChange: setPage, showSizeChanger: false }}
      />
    </>
  );
};

export const OrderTrace: React.FC<{ orderId: string | null; onClose: () => void }> = ({ orderId, onClose }) => {
  const { t } = useTranslation();
  const eventName = useEventName();
  const [events, setEvents] = useState<AdminAuditEvent[] | null>(null);
  const root = orderId && firstOrderId(orderId);

  useEffect(() => {
    if (!root) return;
    let cancelled = false;
    setEvents(null);
    api
      .getAdminAudit({ search: root, limit: TRACE_SIZE })
      .then((response) => !cancelled && setEvents([...response.data.events].reverse()))
      .catch(() => {
        if (cancelled) return;
        setEvents([]);
        message.error(t("billingLoadFailed"));
      });
    return () => {
      cancelled = true;
    };
  }, [root, t]);

  return (
    <Drawer open={!!orderId} onClose={onClose} width={680} title={t("auditTrace")} destroyOnHidden>
      <p className="select-all break-all font-mono text-sm dark:text-white">{root}</p>
      <p className="mb-6 mt-1 text-xs text-slate-500 dark:text-slate-400">{t("auditTraceHint")}</p>
      {!events ? (
        <div className="py-16 text-center"><Spin /></div>
      ) : !events.length ? (
        <Empty description={t("auditEmpty")} />
      ) : (
        <Timeline
          items={events.map((event) => ({
            color: { ok: "green", ignored: "gray", refused: "orange", failed: "red" }[event.outcome],
            children: (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold dark:text-white" title={event.event}>{eventName(event.event)}</span>
                  {event.outcome !== "ok" && <Tag color={OUTCOME_COLORS[event.outcome]}>{t(`auditOutcome_${event.outcome}`)}</Tag>}
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {formatTimestamp(event.time, "datetime")} · {t(`auditSource_${event.source}`, { defaultValue: event.source })}
                    {event.actor && ` · ${t("auditActor", { actor: event.actor })}`}
                  </span>
                </div>
                <Details detail={event.detail} />
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  );
};
