import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Button, Form, Input, Table, message } from "antd";
import { CreditCardOutlined, CrownOutlined, HistoryOutlined, KeyOutlined, LoadingOutlined } from "@ant-design/icons";
import { motion } from "framer-motion";
import { api } from "@/api/api";
import { ScrollableContainer } from "@/components/dictation/video/Widget";
import { ApplyInviteCode } from "@/components/profile/InviteCard";
import { RootState } from "@/redux/store";
import { setIsLoginModalVisible, setUser } from "@/redux/userSlice";
import { PLAN_TITLES, USER_PLAN } from "@/utils/const";
import { discountParams } from "@/utils/invite";
import { packLimits, type PackAccess } from "@/utils/pack";
import { localCurrency, money, type Currency, type PayOption, type SalePlan } from "@/utils/plans";
import { sitePage } from "@/utils/sitePages";
import type { PaymentOrder, PlansOnSale } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";
import AiUsageCard from "./AiUsageCard";
import Checkout from "./Checkout";
import PlanCards from "./PlanCards";
import PlanComparison from "./PlanComparison";
import Subscriptions from "./Subscriptions";

// Lifetime plans and lifetime AI end a century out (see entitlements.is_lifetime on the server)
const LIFETIME_AFTER_MS = 365 * 50 * 86400000;
// Which prices to show, once chosen by hand
const CURRENCY_KEY = "ds_currency";
const savedCurrency = () => {
  const saved = localStorage.getItem(CURRENCY_KEY);
  return saved === "CNY" || saved === "USD" ? saved : null;
};

// A shared link is useful before login. Only mount the account-specific payment
// flow once an identity exists, and clear its state on an account switch.
export const UpgradePlan: React.FC = () => {
  const user = useSelector((state: RootState) => state.user.userInfo);
  const dispatch = useDispatch();
  const { t, i18n } = useTranslation();
  if (user) return <MemberPlans key={user.email} />;
  return (
    <div className="h-full overflow-y-auto custom-scrollbar px-4 py-8">
      <header className="mx-auto max-w-2xl space-y-4 text-center">
        <h2 className="text-3xl font-bold text-slate-900 dark:text-white">{t("choosePlanTitle")}</h2>
        <p className="text-slate-600 dark:text-slate-300">{t("choosePlanDescription")}</p>
        <button type="button" className="glass-btn glass-btn-accent !px-6 !py-2.5" onClick={() => dispatch(setIsLoginModalVisible(true))}>
          {t("packGuestSignIn")}
        </button>
        <p className="text-sm">
          <a href={sitePage("/pricing", i18n.language)} className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">
            {t("seePricing")}
          </a>
        </p>
      </header>
      <PlanComparison limits={packLimits()} />
    </div>
  );
};

const TABS = [
  { key: "plans", label: "purchasePlans", icon: <CreditCardOutlined /> },
  { key: "code", label: "activateWithCode", icon: <KeyOutlined /> },
  { key: "history", label: "paymentHistory", icon: <HistoryOutlined /> },
] as const;

const MemberPlans: React.FC = () => {
  const { t } = useTranslation();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]["key"]>("plans");
  const [sale, setSale] = useState<PlansOnSale | null>(null);
  const [failed, setFailed] = useState(false);
  const [currency, setCurrency] = useState<Currency>(() => savedCurrency() ?? localCurrency());
  const [selected, setSelected] = useState<SalePlan | null>(null);
  const [paidOrder, setPaidOrder] = useState<PaymentOrder | null>(null);
  const [access, setAccess] = useState<PackAccess | null>(null);
  // An invite code can still be applied to this account (nothing bound, nothing paid)
  const [canApplyInvite, setCanApplyInvite] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyForm] = Form.useForm();
  const [paymentHistory, setPaymentHistory] = useState<PaymentOrder[]>([]);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const limits = packLimits(access);
  const pageRef = useRef<HTMLDivElement>(null);
  // Choosing a plan, and coming back, starts at the top of the page
  useEffect(() => {
    pageRef.current?.scrollTo(0, 0);
  }, [selected]);

  const loadPlans = () => {
    setFailed(false);
    return api
      .getPlans()
      .then((response) => setSale(response.data))
      .catch((error) => {
        console.error("Error loading plans:", error);
        setFailed(true);
      });
  };
  const loadAccess = () =>
    api
      .getAiAccess()
      .then((response) => setAccess(response.data))
      .catch((error) => console.error("Error loading AI access:", error));

  useEffect(() => {
    loadPlans();
    loadAccess();
    api
      .getInvite()
      .then((response) => setCanApplyInvite(response.data.canApply))
      .catch((error) => console.error("Error loading the invite code:", error));
  }, []);

  useEffect(() => {
    if (activeTab !== "history") return;
    setPaymentHistoryLoading(true);
    api
      .getOrders()
      .then(async (response) => {
        const orders = await Promise.all(response.data.orders.map(async (order) => {
          if (order.status !== "pending") return order;
          try {
            const status = await api.getOrderStatus(order.orderId);
            return { ...order, status: status.data.status };
          } catch {
            return order;
          }
        }));
        setPaymentHistory(orders);
      })
      .catch(() => setPaymentHistory([]))
      .finally(() => setPaymentHistoryLoading(false));
  }, [activeTab]);

  const chooseCurrency = (next: Currency) => {
    localStorage.setItem(CURRENCY_KEY, next);
    setCurrency(next);
  };

  const handlePaid = (order: PaymentOrder) => {
    if (order.userInfo) dispatch(setUser(order.userInfo));
    setPaidOrder(order);
    loadPlans();
    loadAccess();
    setCanApplyInvite(false);
  };
  const leaveCheckout = () => {
    setSelected(null);
    setPaidOrder(null);
  };
  const retryPayment = async (order: PaymentOrder) => {
    // A history entry has no reusable checkout URL. Select the current matching offer so
    // Checkout creates a fresh Waffo session with the current price and payment methods.
    let plans = sale?.plans ?? [];
    if (!plans.length) {
      try {
        const response = await api.getPlans();
        setSale(response.data);
        plans = response.data.plans;
      } catch (error) {
        console.error("Error loading plans for retry:", error);
        message.error(t("payErrorTitle"));
        return;
      }
    }
    const match = plans.find((item) => item.plan === order.planName && item.duration === order.duration);
    if (!match) {
      message.error(t("payRepricedText"));
      return;
    }
    setActiveTab("plans");
    setSelected(match);
  };
  const subscriptions = sale?.subscriptions ?? [];
  // What was bought, once it is active
  const activeUntil = (option: PayOption) => {
    if (!paidOrder || !selected) return undefined;
    if (option.recurring) {
      const own = subscriptions.find((s) => s.plan === selected.plan && s.duration === selected.duration && s.periodEnd);
      return own && t("payPaidRenews", { date: formatTimestamp(own.periodEnd, "date") });
    }
    const end = selected.plan === "AI" ? access?.aiPackExpireTime : paidOrder.userInfo?.plan?.expireTime;
    return end && end < Date.now() + LIFETIME_AFTER_MS ? t("payPaidUntil", { date: formatTimestamp(end, "date") }) : undefined;
  };
  // One subscription at a time for a membership, and one for the AI pack
  const running = selected && subscriptions.find((s) => s.plan === selected.plan && s.status !== "canceling");

  const handleVerifyCode = async () => {
    try {
      setIsVerifying(true);
      const values = await verifyForm.validateFields();

      const response = await api.verifyMembershipCode(values.code);

      if (response.data && response.data.plan) {
        message.success(t("codeActivated"));
        // Refresh user information
        await fetchUserInfo();
      }
    } catch (error) {
      console.error("Error verifying code:", error);
      const detail = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      if (detail) {
        message.error(`${t("codeFailed")} (${detail})`);
      } else {
        message.error(t("codeFailed"));
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const fetchUserInfo = async () => {
    try {
      // Get current user email from Redux state
      const userEmail = userInfo?.email;

      if (!userEmail) {
        console.error("User email not found");
        return;
      }

      const response = await api.loadUserInfo(userEmail);
      if (response.data) {
        dispatch(setUser(response.data));
      }
    } catch (error) {
      console.error("Error fetching user info:", error);
    }
  };

  const plan = userInfo?.plan;
  const isMember = Boolean(plan && plan.name !== USER_PLAN.FREE);
  const allUnlocked = sale?.lifetime && sale.plans.length === 0;
  const aiUntil = access?.aiPackExpireTime;
  const status = !sale
    ? null
    : sale.lifetime
    ? !allUnlocked && access && (aiUntil && aiUntil > Date.now()
        ? t("lifetimeAiUntil", { date: formatTimestamp(aiUntil, "date") })
        : !access.full && t("lifetimeAiNone"))
    : isMember && plan?.expireTime && t("planCurrentUntil", { date: formatTimestamp(plan.expireTime, "date") });

  const options = sale?.plans.flatMap((p) => p.options) ?? [];
  const inviteDiscount = options.find((option) => option.discount)?.discount;
  const inviteBanner = inviteDiscount ? (
    <p className="mx-auto mb-4 max-w-5xl rounded-xl bg-indigo-50 px-4 py-2.5 text-center text-sm text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-200">
      {t("inviteUpgradeBanner", discountParams(inviteDiscount))}
    </p>
  ) : (
    canApplyInvite && options.length > 0 && (
      <div className="mx-auto mt-5 flex max-w-5xl flex-col items-center justify-center gap-2 sm:flex-row sm:gap-3">
        <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">{t("inviteHaveCode")}</span>
        <ApplyInviteCode
          className="w-full max-w-xs"
          onApplied={() => {
            setCanApplyInvite(false);
            loadPlans();
          }}
        />
      </div>
    )
  );
  // Only for a wrong guess, so only where there is something in both
  const otherCurrency = currency === "CNY" ? "USD" : "CNY";
  const currencyLink = ["CNY", "USD"].every((c) => options.some((option) => option.currency === c)) && (
    <p className="mt-4 text-center text-sm">
      <button
        type="button"
        onClick={() => chooseCurrency(otherCurrency)}
        className="text-slate-600 underline underline-offset-4 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
      >
        {t(otherCurrency === "USD" ? "pricesInUsd" : "pricesInCny")}
      </button>
    </p>
  );

  return (
    <ScrollableContainer ref={pageRef}>
      <div className="px-2 pb-10 md:px-6">
        {!selected && (
          <>
            <header className="mb-5 mt-3 text-center">
              <h2 className="mb-2 text-3xl font-bold text-slate-900 dark:text-white">
                {sale?.lifetime ? <><CrownOutlined className="mr-2 text-amber-500" />{t("lifetimeMemberTitle")}</> : t("choosePlanTitle")}
              </h2>
              <p className="mx-auto max-w-2xl text-slate-600 dark:text-slate-300">
                {t(allUnlocked ? "lifetimeAllUnlocked" : sale?.lifetime ? "lifetimeMemberDesc" : "choosePlanDescription")}
              </p>
              {status && <p className="mt-1 text-sm font-medium text-emerald-700 dark:text-emerald-300">{status}</p>}
            </header>
            <div className="mb-6 flex justify-center">
              <div role="tablist" className="flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
                {TABS.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === key}
                    onClick={() => setActiveTab(key)}
                    className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm transition-colors ${
                      activeTab === key
                        ? "bg-white font-medium text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white"
                        : "text-gray-600 hover:text-slate-900 dark:text-gray-300 dark:hover:text-white"
                    }`}
                  >
                    {icon}
                    {t(label)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === "plans" && (selected ? (
          <motion.div key="checkout" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
            <Checkout
              plan={selected}
              currency={currency}
              subscribed={running ? t(running.duration === selected.duration ? "subscriptionCurrent" : "subscriptionSwitch") : undefined}
              test={sale?.test}
              activeUntil={activeUntil}
              onPaid={handlePaid}
              onBack={leaveCheckout}
              onRepriced={() => {
                setSale(null);
                leaveCheckout();
                loadPlans();
              }}
              onStart={() => navigate("/dictation/video")}
            />
          </motion.div>
        ) : failed ? (
          <div role="alert" className="text-center text-sm dark:text-slate-200">
            {t("packLoadFailed")}
            <Button className="ml-2" onClick={loadPlans}>{t("aiSummaryRetry")}</Button>
          </div>
        ) : !sale ? (
          <div role="status" aria-busy="true" className="flex min-h-[360px] items-center justify-center">
            <LoadingOutlined className="text-4xl text-blue-500 dark:text-blue-400" />
          </div>
        ) : (
          <motion.div key="plans" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            {subscriptions.length > 0 && (
              <div className="mb-5">
                <Subscriptions subscriptions={subscriptions} onChange={(next) => setSale({ ...sale, subscriptions: next })} />
              </div>
            )}
            <AiUsageCard refresh={paidOrder} />
            {inviteDiscount && inviteBanner}
            {!allUnlocked && (
              <>
                <PlanCards
                  plans={sale.plans}
                  currency={currency}
                  lifetime={sale.lifetime}
                  free={sale.lifetime ? !access?.full : !isMember}
                  onSelect={setSelected}
                />
                {currencyLink}
                {!inviteDiscount && inviteBanner}
                <PlanComparison limits={limits} aiOnly={sale.lifetime} />
              </>
            )}
          </motion.div>
        ))}

        {/* Payment history */}
        {activeTab === "history" && (
          <div
            className="mx-auto max-w-5xl bg-white dark:bg-gray-800 p-4 md:p-6 rounded-xl shadow-sm"
            style={{ overflow: "visible" }}
          >
            <div style={{ width: "100%" }}>
              <Table
                loading={paymentHistoryLoading}
                dataSource={paymentHistory}
                rowKey="orderId"
                pagination={{ pageSize: 8 }}
                scroll={{ x: "max-content" }}
                columns={[
                  {
                    title: t("orderId"),
                    dataIndex: "orderId",
                    key: "orderId",
                  },
                  {
                    title: t("plan"),
                    dataIndex: "planName",
                    key: "planName",
                    render: (plan, order) => t(PLAN_TITLES[`${plan}:${order.duration}`] ?? plan),
                  },
                  {
                    title: t("amount"),
                    dataIndex: "amount",
                    key: "amount",
                    render: (amount, order) => money(amount, order.currency),
                  },
                  {
                    title: t("paymentType"),
                    dataIndex: "payType",
                    key: "payType",
                    render: (type) => t(`payType_${type}`),
                  },
                  { title: t("status"), dataIndex: "status", key: "status", render: (status) => t(`payStatus_${status}`) },
                  {
                    title: t("createdAt"),
                    dataIndex: "createdAt",
                    key: "createdAt",
                    render: (text) =>
                      text ? formatTimestamp(text, "locale") : "-",
                  },
                  {
                    title: t("paidAt"),
                    dataIndex: "paidAt",
                    key: "paidAt",
                    render: (text) =>
                      text ? formatTimestamp(text, "locale") : "-",
                  },
                  {
                    title: t("reportActions"),
                    key: "actions",
                    render: (_: unknown, order: PaymentOrder) => order.status === "paid" ? null : (
                      <Button type="link" onClick={() => void retryPayment(order)}>
                        {t("payTryAgain")}
                      </Button>
                    ),
                  },
                ]}
                locale={{
                  emptyText: paymentHistoryLoading
                    ? ""
                    : t("noPaymentHistory"),
                }}
                style={{ width: "100%" }}
              />
            </div>
          </div>
        )}

        {/* Redeem a code */}
        {activeTab === "code" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-md mx-auto mt-8 bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg"
          >
            {/* Code redemption form */}
            <div className="text-center mb-6">
              <div className="text-blue-500 mb-4 text-4xl">
                <KeyOutlined />
              </div>
              <h3 className="text-xl font-bold dark:text-white">
                {t("redeemMembershipCode")}
              </h3>
              <p className="text-gray-600 dark:text-gray-300 mt-2">
                {t("enterVerificationCodeBelow")}
              </p>
            </div>

            {/* Verification code input form */}
            <Form form={verifyForm} layout="vertical">
              <Form.Item
                name="code"
                label={
                  <span className="dark:text-white">
                    {t("verificationCode")}
                  </span>
                }
                rules={[
                  {
                    required: true,
                    message: t("pleaseEnterVerificationCode"),
                  },
                ]}
              >
                <Input
                  placeholder={t("enterVerificationCode")}
                  className="dark:bg-gray-700 dark:text-white"
                  size="large"
                />
              </Form.Item>

              <Form.Item>
                <Button
                  type="primary"
                  size="large"
                  onClick={handleVerifyCode}
                  loading={isVerifying}
                  className="w-full"
                >
                  {t("activateMembership")}
                </Button>
              </Form.Item>
            </Form>

            {/* Help text */}
            <div className="mt-4 text-sm text-gray-500 dark:text-gray-400">
              <p>{t("verificationCodeDescription")}</p>
            </div>
          </motion.div>
        )}

      </div>
    </ScrollableContainer>
  );
};
