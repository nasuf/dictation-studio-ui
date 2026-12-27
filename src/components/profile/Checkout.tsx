import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { AlipayOutlined } from "@ant-design/icons";
import type { PaymentPhase } from "@/hooks/usePayment";
import { SUPPORT_EMAIL } from "@/utils/const";
import { discountParams } from "@/utils/invite";
import { sitePage } from "@/utils/sitePages";

export interface CheckoutPlan {
  title: string;
  symbol: string;
  // Today's payment
  price: number;
  // Before the invite discount
  regularPrice?: number;
  discount?: string;
  // Unset for lifetime
  days?: number;
  // What a subscription costs from the second payment on
  renewal?: { price: number; period: "monthly" | "yearly" };
}

interface Props {
  plan: CheckoutPlan;
  provider: "alipay" | "waffo";
  test?: boolean;
  phase: PaymentPhase;
  orderId?: string;
  // Once paid: when it renews or ends, already formatted
  activeUntil?: string;
  onPay: () => void;
  onReopen: () => void;
  onCheck: () => void;
  onBack: () => void;
  onStart: () => void;
  onDone: () => void;
}

const PRIMARY =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-500 to-green-600 px-5 py-3.5 font-semibold text-white shadow-md transition hover:from-green-600 hover:to-green-700 hover:shadow-lg disabled:cursor-wait disabled:opacity-70 dark:from-orange-500 dark:to-orange-600 dark:hover:from-orange-600 dark:hover:to-orange-700";
const SECONDARY =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 px-5 py-3 font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/60";
const LINK = "text-indigo-700 underline underline-offset-2 dark:text-indigo-300";

// The day a subscription bought today is charged next: the same day of the month, or the month's last
const nextPayment = (period: "monthly" | "yearly", language: string) => {
  const now = new Date();
  const months = period === "monthly" ? 1 : 12;
  const next = new Date(now.getFullYear(), now.getMonth() + months, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(now.getDate(), lastDay));
  const locale = language === "zhTraditional" ? "zh-TW" : language;
  return next.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
};

const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-base font-semibold text-slate-900 dark:text-white" : "text-sm text-slate-600 dark:text-slate-300"}`}>
    <dt>{label}</dt>
    <dd className="text-right tabular-nums">{children}</dd>
  </div>
);

/** The order as it will be charged, and then how far its payment has got. */
export default function Checkout(props: Props) {
  const { plan, provider, test, phase, onBack } = props;
  const { t, i18n } = useTranslation();
  const money = (amount: number) => `${plan.symbol}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
  const { renewal } = plan;

  const promises = [
    { icon: ShieldCheckIcon, text: t("payRefund") },
    renewal && { icon: ArrowPathIcon, text: t("payCancelAnytime") },
    { icon: LockClosedIcon, text: t(provider === "waffo" ? "paySecureWaffo" : "paySecureAlipay") },
  ].filter((promise) => !!promise);

  return (
    <div className="mx-auto mt-4 max-w-4xl">
      {(phase === "idle" || phase === "error" || phase === "failed") && (
        <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
          <ArrowLeftIcon aria-hidden="true" className="h-4 w-4" />
          {t("payBack")}
        </button>
      )}
      <div className="grid overflow-hidden rounded-2xl bg-white shadow-lg dark:bg-gray-800 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-label={t("paySummary")} className="bg-slate-50 p-6 dark:bg-gray-900/40 sm:p-8">
          <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">{t("paySummary")}</h3>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{plan.title}</p>
          <dl className="mt-5 space-y-2.5">
            <Row label={t("payValidFor")}>
              {renewal
                ? t(renewal.period === "monthly" ? "payEveryMonth" : "payEveryYear")
                : plan.days
                ? t("payDays", { days: plan.days })
                : t("permanentValid")}
            </Row>
            <Row label={t("payPrice")}>{money(plan.regularPrice ?? plan.price)}</Row>
            {plan.discount && plan.regularPrice !== undefined && (
              <Row label={t("payInviteDiscount", discountParams(plan.discount))}>
                <span className="text-emerald-700 dark:text-emerald-400">−{money(plan.regularPrice - plan.price)}</span>
              </Row>
            )}
            <div className="border-t border-slate-200 pt-3 dark:border-gray-700">
              <Row label={t("payDueToday")} strong>
                <span className="text-2xl">{money(plan.price)}</span>
              </Row>
              {provider === "waffo" && (
                <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">{t("taxMayApply")}</p>
              )}
            </div>
          </dl>
          <p className="mt-4 rounded-lg bg-white px-3.5 py-2.5 text-sm leading-6 text-slate-700 ring-1 ring-slate-200 dark:bg-gray-800 dark:text-slate-200 dark:ring-gray-700">
            {renewal
              ? t(renewal.period === "monthly" ? "payThenMonthly" : "payThenYearly", {
                  price: money(renewal.price),
                  date: nextPayment(renewal.period, i18n.language),
                })
              : t("payOnce")}
          </p>
          <ul className="mt-5 space-y-2.5 text-sm leading-5 text-slate-600 dark:text-slate-300">
            {promises.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-2.5">
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {text}
              </li>
            ))}
          </ul>
        </section>
        <section className="flex min-h-[420px] flex-col p-6 sm:p-8">
          {phase === "idle" || phase === "opening" ? (
            <div className="my-auto space-y-5">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{t("payTitle")}</h3>
              <div className="flex items-center gap-3.5 rounded-xl border-2 border-green-500 bg-green-50/70 p-4 dark:border-orange-500 dark:bg-gray-700/60">
                {provider === "waffo" ? (
                  <CreditCardIcon aria-hidden="true" className="h-7 w-7 shrink-0 text-indigo-600 dark:text-indigo-300" />
                ) : (
                  <AlipayOutlined aria-hidden="true" className="text-[28px] text-[#1677ff]" />
                )}
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {t(provider === "waffo" ? (renewal ? "payMethodsRenewing" : "payMethodsOnce") : "alipay")}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {test ? t("paymentTestMode") : t(provider === "waffo" ? "payWaffoHint" : "payAlipayHint")}
                  </p>
                </div>
              </div>
              <button type="button" onClick={props.onPay} disabled={phase === "opening"} className={PRIMARY}>
                {phase === "opening" ? (
                  <>
                    <ArrowPathIcon aria-hidden="true" className="h-5 w-5 animate-spin" />
                    {t("payOpening")}
                  </>
                ) : (
                  <>
                    <LockClosedIcon aria-hidden="true" className="h-5 w-5" />
                    {t("payButton", { price: money(plan.price) })}
                  </>
                )}
              </button>
              <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
                <Trans
                  i18nKey="payAgree"
                  components={{
                    terms: <a className={LINK} target="_blank" rel="noreferrer" href={sitePage("/terms", i18n.language)} />,
                    refunds: <a className={LINK} target="_blank" rel="noreferrer" href={sitePage("/refunds", i18n.language)} />,
                  }}
                />
              </p>
            </div>
          ) : (
            <PaymentProgress {...props} phase={phase} />
          )}
        </section>
      </div>
    </div>
  );
}

// What each phase says, and what can be done in it. `step` is the one under way: pay, confirm, start
const PROGRESS = {
  waiting: { step: 0, icon: CreditCardIcon, tone: "busy", title: "payWaitingTitle", text: "payWaitingText" },
  blocked: { step: 0, icon: ExclamationTriangleIcon, tone: "warn", title: "payBlockedTitle", text: "payBlockedText" },
  checking: { step: 1, icon: ArrowPathIcon, tone: "busy", title: "payCheckingTitle", text: "payCheckingText" },
  unpaid: { step: 0, icon: ClockIcon, tone: "warn", title: "payUnpaidTitle", text: "payUnpaidText" },
  timeout: { step: 1, icon: ClockIcon, tone: "warn", title: "payTimeoutTitle", text: "payTimeoutText" },
  failed: { step: 0, icon: ExclamationTriangleIcon, tone: "bad", title: "payFailedTitle", text: "payFailedText" },
  error: { step: 0, icon: ExclamationTriangleIcon, tone: "bad", title: "payErrorTitle", text: "payErrorText" },
  paid: { step: 3, icon: CheckIcon, tone: "good", title: "payPaidTitle", text: "payPaidText" },
} as const;
const TONES = {
  busy: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300",
  warn: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
  bad: "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300",
  good: "bg-emerald-500 text-white",
};

function PaymentProgress({ plan, phase, orderId, activeUntil, onPay, onReopen, onCheck, onBack, onStart, onDone }: Props & { phase: keyof typeof PROGRESS }) {
  const { t } = useTranslation();
  const { step, icon: Icon, tone, title, text } = PROGRESS[phase];
  const steps = [t("payStepPay"), t("payStepConfirm"), t("payStepActive")];

  return (
    <div className="flex flex-1 flex-col">
      <ol className="flex items-center gap-2 text-xs" aria-label={t("payTitle")}>
        {steps.map((name, index) => (
          <li key={name} aria-current={index === step ? "step" : undefined} className="flex flex-1 items-center gap-2 last:flex-none">
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-semibold ${
                index < step
                  ? "bg-emerald-500 text-white"
                  : index === step
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
              }`}
            >
              {index < step ? <CheckIcon aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span className={index <= step ? "font-medium text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"}>{name}</span>
            {index < 2 && <span aria-hidden="true" className={`h-px flex-1 ${index < step ? "bg-emerald-500" : "bg-gray-200 dark:bg-gray-700"}`} />}
          </li>
        ))}
      </ol>

      <div role="status" aria-live="polite" className="my-auto py-8 text-center">
        <span className={`relative mx-auto grid h-16 w-16 place-items-center rounded-full ${TONES[tone]}`}>
          {tone === "busy" && (
            <span aria-hidden="true" className="absolute inset-0 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600 motion-reduce:animate-none dark:border-indigo-900 dark:border-t-indigo-300" />
          )}
          <Icon aria-hidden="true" className="h-7 w-7" strokeWidth={phase === "paid" ? 3 : 1.5} />
        </span>
        <h3 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">{t(title)}</h3>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-300">
          {t(text, { email: SUPPORT_EMAIL, plan: plan.title })}
          {phase === "paid" && activeUntil && ` ${activeUntil}`}
        </p>
        {orderId && <p className="mt-3 select-all text-xs text-slate-500 dark:text-slate-400">{t("orderId")}: {orderId}</p>}
      </div>

      <div className="space-y-2.5">
        {phase === "paid" ? (
          <>
            <button type="button" onClick={onStart} className={PRIMARY}>{t("payStart")}</button>
            <button type="button" onClick={onDone} className={SECONDARY}>{t("payViewPlans")}</button>
          </>
        ) : phase === "failed" || phase === "error" ? (
          <>
            <button type="button" onClick={onPay} className={PRIMARY}>{t("payTryAgain")}</button>
            <button type="button" onClick={onBack} className={SECONDARY}>{t("payBack")}</button>
          </>
        ) : phase === "timeout" ? (
          <button type="button" onClick={onDone} className={PRIMARY}>{t("payViewPlans")}</button>
        ) : (
          <>
            {(phase === "blocked" || phase === "unpaid") && (
              <button type="button" onClick={onReopen} className={PRIMARY}>{t("payReopen")}</button>
            )}
            {phase !== "checking" && (
              <button type="button" onClick={onCheck} className={SECONDARY}>{t("payCheckNow")}</button>
            )}
            <div className="flex justify-center gap-5 pt-1 text-sm">
              {phase === "waiting" && (
                <button type="button" onClick={onReopen} className={LINK}>{t("payReopen")}</button>
              )}
              <button type="button" onClick={onBack} className="text-gray-600 underline underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
                {t("payCancelOrder")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
