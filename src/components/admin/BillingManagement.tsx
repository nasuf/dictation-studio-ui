import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  Descriptions,
  Drawer,
  Input,
  Select,
  Statistic,
  Table,
  Tabs,
  Tag,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { ReloadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import {
  AdminBillingOverview,
  AdminHistoryEntry,
  AdminInviter,
  AdminMember,
  AdminMemberDetail,
  AdminOrder,
  AdminReferral,
  AdminReferralEvent,
  MembershipStatus,
  ReferralInfo,
} from "@/utils/type";
import { formatTimestamp } from "@/utils/util";
import { discountParams } from "@/utils/invite";
import { money } from "@/utils/plans";
import { AuditTab, OrderTrace } from "./BillingAudit";
import MethodsTab from "./BillingMethods";
import PricesTab from "./BillingPrices";

// Billing pages: orders, members, invite codes, bindings and the audit trail, all read-only; the prices, and the ways
// to pay, which can be changed.
// Clicking an email opens everything billing knows about that user.

const PAGE_SIZE = 50;
const bothTotals = (cny: string, usd: string) => (Number(usd) ? `¥${cny} + US$${usd}` : `¥${cny}`);
const ORDER_STATUS_COLORS: Record<string, string> = {
  paid: "green",
  pending: "gold",
  failed: "red",
  expired: "default",
};
const MEMBERSHIP_COLORS: Record<MembershipStatus, string> = {
  lifetime_ai: "magenta",
  lifetime: "purple",
  active: "green",
  expired: "default",
  free: "default",
};
const EVENT_COLORS: Record<string, string> = {
  bound: "blue",
  bind_rejected: "red",
  first_order_paid: "green",
  rewarded: "purple",
  reward_cancelled: "default",
  extra_discounted_order: "orange",
};
// Lifetime plans end a century out (see entitlements.is_lifetime on the server)
const LIFETIME_AFTER_MS = 365 * 50 * 86400000;

const time = (ms: number | null | undefined) => (ms ? formatTimestamp(ms, "datetime") : "-");

const BillingManagement: React.FC = () => {
  const { t } = useTranslation();
  const [overview, setOverview] = useState<AdminBillingOverview | null>(null);
  const [tab, setTab] = useState("orders");
  const [detailEmail, setDetailEmail] = useState<string | null>(null);
  const [traceId, setTraceId] = useState<string | null>(null);
  // Bumped by the refresh button so the open tab reloads
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api
      .getAdminBillingOverview()
      .then((response) => setOverview(response.data))
      .catch(() => message.error(t("billingLoadFailed")));
  }, [reloadKey, t]);

  const expiry = (ms: number | null | undefined) =>
    !ms ? "-" : ms > Date.now() + LIFETIME_AFTER_MS ? t("permanentValid") : formatTimestamp(ms, "date");
  const emailLink = (email: string | null, name?: string) =>
    email ? (
      <button type="button" className="text-left text-indigo-600 hover:underline" onClick={() => setDetailEmail(email)}>
        <div>{email}</div>
        {name && <div className="text-gray-400">{name}</div>}
      </button>
    ) : (
      "-"
    );
  const membershipTag = (status: MembershipStatus) => (
    <Tag color={MEMBERSHIP_COLORS[status]}>{t(`billingMembership_${status}`)}</Tag>
  );
  const referralCell = (referral: ReferralInfo | null) =>
    referral ? (
      <div>
        <Tag color="blue">{referral.code}</Tag>
        <span className="text-gray-500">
          {t("inviteDiscountShort", discountParams(referral.discount))} · ¥{referral.regularAmount}
        </span>
      </div>
    ) : (
      "-"
    );
  const rewardCell = (type: string | null, days: number | null) =>
    type ? `${t(`billingReward_${type}`)}${days ? ` +${days}${t("billingDays")}` : ""}` : "-";

  const orderLink = (id: string) => (
    <button type="button" className="font-mono text-left text-indigo-600 hover:underline" title={t("auditTrace")} onClick={() => setTraceId(id)}>
      {id}
    </button>
  );

  const shared = { t, emailLink, orderLink, membershipTag, referralCell, rewardCell, expiry, reloadKey };

  const stats = overview && [
    { title: t("billingPaidOrders"), value: overview.paid_orders },
    { title: t("billingRevenue"), value: overview.revenue, prefix: "¥" },
    ...(Number(overview.revenue_usd) ? [{ title: t("billingRevenue"), value: overview.revenue_usd, prefix: "US$" }] : []),
    { title: t("billingInviteCodes"), value: overview.invite_codes },
    { title: t("billingBindings"), value: overview.bindings },
    { title: t("billingConverted"), value: overview.converted },
    { title: t("billingMembershipDaysGiven"), value: overview.membership_days },
    { title: t("billingAiDaysGiven"), value: overview.ai_days },
  ];

  return (
    <div className="h-full flex flex-col p-2 sm:p-4 md:p-6 overflow-auto">
      <Card
        className="dark:text-gray-200 dark:border-white/10"
        title={
          <div className="flex justify-between items-center gap-2">
            <span className="text-base sm:text-lg font-semibold dark:text-white">{t("billingManagement")}</span>
            <Button type="primary" size="small" icon={<ReloadOutlined />} onClick={() => setReloadKey((k) => k + 1)}>
              {t("refresh")}
            </Button>
          </div>
        }
      >
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 2xl:grid-cols-7 gap-3 mb-4">
            {stats.map((stat) => (
              <div key={`${stat.title}${stat.prefix ?? ""}`} className="rounded-xl bg-gray-50 dark:bg-white/5 p-3">
                <Statistic title={stat.title} value={stat.value} prefix={stat.prefix} valueStyle={{ fontSize: 20 }} />
              </div>
            ))}
          </div>
        )}
        <Tabs
          activeKey={tab}
          onChange={setTab}
          destroyOnHidden
          items={[
            { key: "orders", label: t("billingTabOrders"), children: <OrdersTab {...shared} /> },
            { key: "members", label: t("billingTabMembers"), children: <MembersTab {...shared} /> },
            { key: "inviters", label: t("billingTabInviters"), children: <InvitersTab {...shared} /> },
            { key: "referrals", label: t("billingTabReferrals"), children: <ReferralsTab {...shared} /> },
            { key: "prices", label: t("pricesTab"), children: <PricesTab reloadKey={reloadKey} /> },
            { key: "methods", label: t("methodsTab"), children: <MethodsTab reloadKey={reloadKey} /> },
            { key: "audit", label: t("auditTab"), children: <AuditTab emailLink={emailLink} onTrace={setTraceId} reloadKey={reloadKey} /> },
          ]}
        />
      </Card>
      <MemberDrawer email={detailEmail} onClose={() => setDetailEmail(null)} {...shared} />
      <OrderTrace orderId={traceId} onClose={() => setTraceId(null)} />
    </div>
  );
};

interface SharedProps {
  t: (key: string, options?: Record<string, unknown>) => string;
  emailLink: (email: string | null, name?: string) => React.ReactNode;
  orderLink: (id: string) => React.ReactNode;
  membershipTag: (status: MembershipStatus) => React.ReactNode;
  referralCell: (referral: ReferralInfo | null) => React.ReactNode;
  rewardCell: (type: string | null, days: number | null) => React.ReactNode;
  expiry: (ms: number | null | undefined) => string;
  reloadKey: number;
}

const tableProps = {
  size: "small" as const,
  scroll: { x: "max-content" },
  className: "[&_.ant-table-thead>tr>th]:text-xs [&_.ant-table-tbody>tr>td]:text-xs",
};

// A list from the server, reloaded when its arguments or the refresh key change
function useList<T>(load: () => Promise<T[]>, deps: unknown[]) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const { t } = useTranslation();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    run()
      .then((data) => !cancelled && setRows(data))
      .catch(() => !cancelled && message.error(t("billingLoadFailed")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [run, t]);
  return { rows, loading };
}

const OrdersTab: React.FC<SharedProps> = ({ t, emailLink, orderLink, referralCell, reloadKey }) => {
  const [status, setStatus] = useState<string | undefined>();
  const [email, setEmail] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const { rows, loading } = useList<AdminOrder>(
    () =>
      api
        .getAdminOrders({ status, email: email || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
        .then((response) => {
          setTotal(response.data.total);
          return response.data.orders;
        }),
    [status, email, page, reloadKey]
  );

  const columns: ColumnsType<AdminOrder> = [
    { title: t("billingOrderId"), dataIndex: "orderId", render: orderLink },
    { title: t("billingUser"), dataIndex: "email", render: (e, r) => emailLink(e, r.username) },
    { title: t("billingProduct"), render: (_, r) => `${r.planName} · ${r.duration}${t("billingDays")}` },
    { title: t("billingAmount"), dataIndex: "amount", render: (a, r) => `${r.currency === "USD" ? "US$" : "¥"}${a}` },
    {
      title: t("status"),
      dataIndex: "status",
      render: (s) => <Tag color={ORDER_STATUS_COLORS[s]}>{t(`billingOrderStatus_${s}`)}</Tag>,
    },
    { title: t("billingPayType"), dataIndex: "payType", render: (type) => t(`payType_${type}`) },
    { title: t("billingInviteDiscount"), dataIndex: "referral", render: referralCell },
    { title: t("billingCreatedAt"), dataIndex: "createdAt", render: time },
    { title: t("billingPaidAt"), dataIndex: "paidAt", render: time },
    { title: t("billingTradeNo"), dataIndex: "tradeNo", render: (n) => n || "-" },
  ];

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <Select
          allowClear
          placeholder={t("status")}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          className="w-36"
          options={["paid", "pending", "failed", "expired"].map((s) => ({
            value: s,
            label: t(`billingOrderStatus_${s}`),
          }))}
        />
        <Input.Search
          allowClear
          placeholder={t("billingSearchEmail")}
          onSearch={(value) => {
            setEmail(value.trim());
            setPage(1);
          }}
          className="max-w-xs"
        />
      </div>
      <Table
        {...tableProps}
        rowKey="orderId"
        columns={columns}
        dataSource={rows}
        loading={loading}
        pagination={{ current: page, pageSize: PAGE_SIZE, total, onChange: setPage, showSizeChanger: false }}
      />
    </>
  );
};

const MembersTab: React.FC<SharedProps> = ({ t, emailLink, membershipTag, expiry, reloadKey }) => {
  const [all, setAll] = useState(false);
  const [email, setEmail] = useState("");
  const { rows, loading } = useList<AdminMember>(
    () => api.getAdminMembers({ all, email }).then((response) => response.data.members),
    [all, email, reloadKey]
  );

  const columns: ColumnsType<AdminMember> = [
    { title: t("billingUser"), dataIndex: "email", render: (e, r) => emailLink(e, r.username) },
    { title: t("billingMembershipStatus"), dataIndex: "membership", render: membershipTag },
    { title: t("plan"), render: (_, r) => r.plan?.name || "Free" },
    { title: t("expireTime"), render: (_, r) => expiry(r.plan?.expireTime ?? r.plan?.nextPaymentTime) },
    { title: t("billingAiUntil"), dataIndex: "aiExpireTime", render: expiry },
    { title: t("billingPaidOrders"), dataIndex: "paidOrders" },
    { title: t("billingPaidTotal"), dataIndex: "paidTotal", render: (a, r) => bothTotals(a, r.paidTotalUsd) },
    {
      title: t("billingLastSource"),
      dataIndex: "lastSource",
      render: (s, r) => (s ? `${s} · ${time(r.lastGrantedAt)}` : "-"),
    },
    { title: t("billingInviteCode"), dataIndex: "inviteCode", render: (c) => c || "-" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <Input.Search
          allowClear
          placeholder={t("billingSearchEmail")}
          onSearch={(value) => setEmail(value.trim())}
          className="max-w-xs"
        />
        <Checkbox checked={all} onChange={(e) => setAll(e.target.checked)}>
          {t("billingIncludeFree")}
        </Checkbox>
      </div>
      <Table {...tableProps} rowKey="email" columns={columns} dataSource={rows} loading={loading} />
    </>
  );
};

const InvitersTab: React.FC<SharedProps> = ({ t, emailLink, reloadKey }) => {
  const { rows, loading } = useList<AdminInviter>(
    () => api.getAdminInviters().then((response) => response.data.inviters),
    [reloadKey]
  );
  const columns: ColumnsType<AdminInviter> = [
    { title: t("billingInviteCode"), dataIndex: "code", render: (c) => <span className="font-mono">{c}</span> },
    { title: t("billingOwner"), dataIndex: "email", render: (e, r) => emailLink(e, r.username) },
    { title: t("billingBindings"), dataIndex: "invited" },
    { title: t("billingConverted"), dataIndex: "paid" },
    { title: t("billingRevenue"), dataIndex: "revenue", render: (a, r) => bothTotals(a, r.revenueUsd) },
    { title: t("billingMembershipDaysGiven"), dataIndex: "membershipDays" },
    { title: t("billingAiDaysGiven"), dataIndex: "aiDays" },
    { title: t("billingCreatedAt"), dataIndex: "createdAt", render: time },
  ];
  return <Table {...tableProps} rowKey="code" columns={columns} dataSource={rows} loading={loading} />;
};

const referralColumns = ({ t, emailLink, rewardCell }: SharedProps): ColumnsType<AdminReferral> => [
  { title: t("billingInvitee"), dataIndex: "invitee", render: (e, r) => emailLink(e, r.inviteeName) },
  { title: t("billingInviter"), dataIndex: "inviter", render: (e, r) => emailLink(e, r.inviterName) },
  { title: t("billingInviteCode"), dataIndex: "code", render: (c) => <span className="font-mono">{c}</span> },
  { title: t("billingBindSource"), dataIndex: "bindSource", render: (s) => t(`billingBindSource_${s}`) },
  { title: t("billingBoundAt"), dataIndex: "boundAt", render: time },
  {
    title: t("billingFirstOrder"),
    render: (_, r) =>
      r.firstOrderId ? (
        <div>
          <div className="font-mono">{r.firstOrderId}</div>
          <div className="text-gray-500">
            {money(r.paidAmount!, r.currency ?? "CNY")}{" "}
            <span className="line-through">{money(r.regularAmount!, r.currency ?? "CNY")}</span> · {time(r.paidAt)}
          </div>
        </div>
      ) : (
        <Tag>{t("billingNotPaidYet")}</Tag>
      ),
  },
  { title: t("billingReward"), render: (_, r) => r.refundedAt
    ? <Tag>{t("billingRewardRefunded")}</Tag>
    : r.rewardDueAt
    ? <Tag color="gold">{t("billingRewardDue", { date: time(r.rewardDueAt) })}</Tag>
    : rewardCell(r.rewardType, r.rewardDays) },
];

const ReferralsTab: React.FC<SharedProps> = (props) => {
  const { rows, loading } = useList<AdminReferral>(
    () => api.getAdminReferrals().then((response) => response.data.referrals),
    [props.reloadKey]
  );
  return (
    <Table {...tableProps} rowKey="invitee" columns={referralColumns(props)} dataSource={rows} loading={loading} />
  );
};

const eventColumns = ({ t, emailLink }: SharedProps): ColumnsType<AdminReferralEvent> => [
  { title: t("billingTime"), dataIndex: "createdAt", render: time },
  {
    title: t("billingEvent"),
    dataIndex: "event",
    render: (e) => <Tag color={EVENT_COLORS[e]}>{t(`billingEvent_${e}`, { defaultValue: e })}</Tag>,
  },
  { title: t("billingInvitee"), dataIndex: "invitee", render: (e) => emailLink(e) },
  { title: t("billingInviter"), dataIndex: "inviter", render: (e) => emailLink(e) },
  { title: t("billingInviteCode"), dataIndex: "code", render: (c) => c || "-" },
  { title: t("billingOrderId"), dataIndex: "orderId", render: (id) => id || "-" },
  {
    title: t("billingDetail"),
    dataIndex: "detail",
    render: (d) => (d && Object.keys(d).length ? <code className="text-[11px]">{JSON.stringify(d)}</code> : "-"),
  },
];

const MemberDrawer: React.FC<SharedProps & { email: string | null; onClose: () => void }> = (props) => {
  const { email, onClose, t, orderLink, membershipTag, referralCell, expiry } = props;
  const [detail, setDetail] = useState<AdminMemberDetail | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    setDetail(null);
    api
      .getAdminMemberDetail(email)
      .then((response) => !cancelled && setDetail(response.data))
      .catch(() => message.error(t("billingLoadFailed")));
    return () => {
      cancelled = true;
    };
  }, [email, t]);

  const historyColumns: ColumnsType<AdminHistoryEntry> = [
    { title: t("billingTime"), dataIndex: "time", render: time },
    { title: t("billingDaysAdded"), dataIndex: "daysAdded" },
    { title: t("billingSource"), dataIndex: "source", render: (s) => s || "-" },
    { title: t("billingOrderId"), dataIndex: "orderId", render: (id) => id || "-" },
    { title: t("billingCode"), dataIndex: "code", render: (c) => c || "-" },
  ];
  const orderColumns: ColumnsType<AdminMemberDetail["orders"][number]> = [
    { title: t("billingOrderId"), dataIndex: "orderId", render: orderLink },
    { title: t("billingProduct"), render: (_, r) => `${r.planName} · ${r.duration}${t("billingDays")}` },
    { title: t("billingAmount"), dataIndex: "amount", render: (a, r) => `${r.currency === "USD" ? "US$" : "¥"}${a}` },
    {
      title: t("status"),
      dataIndex: "status",
      render: (s) => <Tag color={ORDER_STATUS_COLORS[s]}>{t(`billingOrderStatus_${s}`)}</Tag>,
    },
    { title: t("billingInviteDiscount"), dataIndex: "referral", render: referralCell },
    { title: t("billingCreatedAt"), dataIndex: "createdAt", render: time },
    { title: t("billingPaidAt"), dataIndex: "paidAt", render: time },
  ];
  const section = (title: string, node: React.ReactNode) => (
    <div className="mt-6">
      <h3 className="text-sm font-semibold mb-2 dark:text-white">{title}</h3>
      {node}
    </div>
  );

  return (
    <Drawer open={Boolean(email)} onClose={onClose} width={960} title={email} destroyOnHidden>
      {detail && (
        <>
          <Descriptions size="small" column={2} bordered>
            <Descriptions.Item label={t("billingUsername")}>{detail.username || "-"}</Descriptions.Item>
            <Descriptions.Item label={t("billingMembershipStatus")}>{membershipTag(detail.membership)}</Descriptions.Item>
            <Descriptions.Item label={t("plan")}>{detail.plan?.name || "Free"}</Descriptions.Item>
            <Descriptions.Item label={t("expireTime")}>
              {expiry(detail.plan?.expireTime ?? detail.plan?.nextPaymentTime)}
            </Descriptions.Item>
            <Descriptions.Item label={t("billingAiUntil")}>{expiry(detail.aiExpireTime)}</Descriptions.Item>
            <Descriptions.Item label={t("billingInviteCode")}>{detail.inviteCode || "-"}</Descriptions.Item>
          </Descriptions>
          {section(
            t("billingOrders"),
            <Table {...tableProps} rowKey="orderId" columns={orderColumns} dataSource={detail.orders} pagination={false} />
          )}
          {section(
            t("billingReferralsOfUser"),
            <Table
              {...tableProps}
              rowKey="invitee"
              columns={referralColumns(props)}
              dataSource={detail.referrals}
              pagination={false}
            />
          )}
          {section(
            t("billingPlanHistory"),
            <Table
              {...tableProps}
              rowKey={(r) => `${r.time}-${r.orderId}-${r.code}`}
              columns={historyColumns}
              dataSource={detail.planHistory}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
            />
          )}
          {section(
            t("billingAiHistory"),
            <Table
              {...tableProps}
              rowKey={(r) => `${r.time}-${r.orderId}-${r.code}`}
              columns={historyColumns}
              dataSource={detail.entitlementHistory}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
            />
          )}
          {section(
            t("billingTabEvents"),
            <Table
              {...tableProps}
              rowKey="id"
              columns={eventColumns(props)}
              dataSource={detail.events}
              pagination={{ pageSize: 10, hideOnSinglePage: true }}
            />
          )}
        </>
      )}
    </Drawer>
  );
};

export default BillingManagement;
