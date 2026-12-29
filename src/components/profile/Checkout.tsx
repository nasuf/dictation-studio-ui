import { useState, type ReactNode } from "react";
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
import { AlipayOutlined, WechatOutlined } from "@ant-design/icons";
import { usePayment, type PaymentPhase } from "@/hooks/usePayment";
import { PLAN_TITLES, SUPPORT_EMAIL } from "@/utils/const";
import { discountParams } from "@/utils/invite";
import { aboutInYuan, money, nextPayment, offered, renewingSaving, type Currency, type PayMethod, type PayOption, type SalePlan } from "@/utils/plans";
import { sitePage } from "@/utils/sitePages";
import type { PaymentOrder } from "@/utils/type";

interface Props {
  // As it was chosen: once it is paid, the plans on offer change
  plan: SalePlan;
  currency: Currency;
  // Why it can't be subscribed to now: there is a subscription already
  subscribed?: string;
  test?: boolean;
  // Once paid: when it renews or ends, already formatted
  activeUntil: (option: PayOption) => string | undefined;
  onPaid: (order: PaymentOrder) => void;
  onBack: () => void;
  // The price has changed since the plans were loaded
  onRepriced: () => void;
  onStart: () => void;
}

const PRIMARY =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-3.5 font-semibold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-wait disabled:opacity-70 dark:bg-orange-600 dark:hover:bg-orange-700";
const SECONDARY =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-gray-300 px-5 py-3 font-medium text-gray-700 transition hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/60";
const LINK = "text-indigo-700 underline underline-offset-2 dark:text-indigo-300";

const METHOD_ICONS: Record<PayMethod, ReactNode> = {
  alipay: <AlipayOutlined aria-hidden="true" className="text-2xl text-[#1677ff]" />,
  wechat: <WechatOutlined aria-hidden="true" className="text-2xl text-[#07c160]" />,
  card: <CreditCardIcon aria-hidden="true" className="h-6 w-6 text-indigo-600 dark:text-indigo-300" />,
  subscription: <CreditCardIcon aria-hidden="true" className="h-6 w-6 text-indigo-600 dark:text-indigo-300" />,
};
const METHOD_NAMES: Record<PayMethod, string> = {
  alipay: "alipay",
  wechat: "wechatPay",
  card: "payMethodsOnce",
  subscription: "payMethodsRenewing",
};

const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-base font-semibold text-slate-900 dark:text-white" : "text-sm text-slate-600 dark:text-slate-300"}`}>
    <dt>{label}</dt>
    <dd className="text-right tabular-nums">{children}</dd>
  </div>
);

/** One of a few, as a radio button that looks like a card. */
const Choice = ({ name, checked, disabled, onChoose, icon, title, badge, hint, price, about }: {
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChoose: () => void;
  icon?: ReactNode;
  title: string;
  badge?: string;
  hint?: string;
  price: string;
  // The price in the user's own currency
  about?: string;
}) => (
  <label
    className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500 ${
      checked
        ? "border-green-500 bg-green-50/70 ring-1 ring-green-500 dark:border-orange-500 dark:bg-gray-700/60 dark:ring-orange-500"
        : "border-gray-200 dark:border-gray-600"
    } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-gray-400"}`}
  >
    <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChoose} className="h-4 w-4 shrink-0 accent-green-600 dark:accent-orange-500" />
    {icon}
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-slate-900 dark:text-white">
        {title}
        {badge && (
          <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs leading-none text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100">{badge}</span>
        )}
      </span>
      {hint && <span className="block text-sm text-slate-600 dark:text-slate-300">{hint}</span>}
    </span>
    <span className="shrink-0 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
      {price}
      {about && <span className="block text-sm font-normal text-slate-600 dark:text-slate-300">{about}</span>}
    </span>
  </label>
);

/** How to pay the chosen plan: renewing or once, with what, and then how far the payment has got. */
export default function Checkout({ plan, currency, subscribed, test, activeUntil, onPaid, onBack, onRepriced, onStart }: Props) {
  const { t, i18n } = useTranslation();
  const payment = usePayment(onPaid);
  const options = offered(plan.options, currency);
  const renewing = options.filter((option) => option.recurring);
  const once = options.filter((option) => !option.recurring);
  const [method, setMethod] = useState<PayMethod>(() => {
    // In China a year or a month is usually paid once; elsewhere subscribing is, and costs less
    const first = currency === "USD" ? [...renewing, ...once] : [...once, ...renewing];
    return (first.find((option) => !(option.recurring && subscribed)) ?? first[0]).method;
  });
  const option = options.find((o) => o.method === method)!;
  const chosen = option.recurring ? renewing : once;
  const show = (amount: string | number) => money(amount, option.currency);
  const monthly = plan.duration === 30;
  const title = t(PLAN_TITLES[`${plan.plan}:${plan.duration}`]);
  const { phase } = payment;
  const pay = () => payment.start({ plan: plan.plan, duration: plan.duration, method, price: option.price, language: i18n.language });
  const locale = i18n.language === "zhTraditional" ? "zh-TW" : i18n.language;
  const canPay = !(option.recurring && subscribed);

  const promises = [
    { icon: ShieldCheckIcon, text: t("payRefund") },
    option.recurring && { icon: ArrowPathIcon, text: t("payCancelAnytime") },
    { icon: LockClosedIcon, text: t("paySecure") },
  ].filter((promise) => !!promise);

  return (
    <div className="mx-auto max-w-5xl">
      {(phase === "idle" || phase === "error" || phase === "failed") && (
        <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white">
          <ArrowLeftIcon aria-hidden="true" className="h-4 w-4" />
          {t("payBack")}
        </button>
      )}
      <div className="grid overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <section className="flex min-h-[420px] flex-col p-6 sm:p-8">
          {phase === "idle" || phase === "opening" ? (
            <fieldset disabled={phase === "opening"} className="space-y-6">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h3>
              {renewing.length > 0 && once.length > 0 && (
                <div role="radiogroup" aria-label={t("payHow")} className="space-y-2.5">
                  <h4 className="text-sm font-medium text-slate-600 dark:text-slate-300">{t("payHow")}</h4>
                  {(currency === "USD" ? [renewing, once] : [once, renewing]).map((group) => {
                    const [first] = group;
                    const blocked = Boolean(first.recurring && subscribed);
                    const saving = first.recurring ? renewingSaving(first, once[0]) : 0;
                    return (
                      <Choice
                        key={first.method}
                        name="pay-how"
                        checked={group === chosen}
                        disabled={blocked}
                        onChoose={() => setMethod(first.method)}
                        title={t(first.recurring ? (monthly ? "payRenewMonthly" : "payRenewYearly") : "payOneTime")}
                        badge={saving > 0 ? t("payRenewSaving", { percent: saving }) : undefined}
                        about={currency === "CNY" && first.currency === "USD" ? t("payAbout", { price: money(aboutInYuan(first.price), "CNY") }) : undefined}
                        hint={blocked ? subscribed : first.recurring ? t("payRenewHint") : t("payOneTimeHint", { days: plan.duration })}
                        price={money(first.price, first.currency) + (first.recurring ? ` / ${t(monthly ? "monthUnit" : "oneYear")}` : "")}
                      />
                    );
                  })}
                </div>
              )}
              <div role="radiogroup" aria-label={t("payWith")} className="space-y-2.5">
                <h4 className="text-sm font-medium text-slate-600 dark:text-slate-300">{t("payWith")}</h4>
                {chosen.map((o) => (
                  <Choice
                    key={o.method}
                    name="pay-with"
                    checked={o.method === method}
                    onChoose={() => setMethod(o.method)}
                    icon={METHOD_ICONS[o.method]}
                    title={t(METHOD_NAMES[o.method])}
                    hint={o.currency !== currency ? t(o.currency === "USD" ? "payChargedInUsd" : "payChargedInCny") : undefined}
                    price={money(o.price, o.currency)}
                  />
                ))}
              </div>
              <div className="space-y-3">
                {canPay ? (
                  <button type="button" onClick={pay} className={PRIMARY}>
                    {phase === "opening" ? (
                      <>
                        <ArrowPathIcon aria-hidden="true" className="h-5 w-5 animate-spin" />
                        {t("payOpening")}
                      </>
                    ) : (
                      <>
                        <LockClosedIcon aria-hidden="true" className="h-5 w-5" />
                        {t("payButton", { price: show(option.price) })}
                      </>
                    )}
                  </button>
                ) : (
                  <p className="rounded-xl bg-gray-100 px-4 py-3 text-center text-sm text-slate-700 dark:bg-gray-700/60 dark:text-slate-200">{subscribed}</p>
                )}
                {test && <p className="text-center text-sm font-medium text-amber-700 dark:text-amber-300">{t("paymentTestMode")}</p>}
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
            </fieldset>
          ) : (
            <PaymentProgress
              title={title}
              phase={phase}
              orderId={payment.orderId}
              activeUntil={activeUntil(option)}
              onPay={pay}
              onReopen={payment.reopen}
              onCheck={payment.checkNow}
              onBack={payment.reset}
              onStart={onStart}
              onDone={onBack}
              onRepriced={onRepriced}
            />
          )}
        </section>
        <section aria-label={t("paySummary")} className="border-t border-gray-200 bg-slate-50 p-6 dark:border-gray-700 dark:bg-gray-900/40 sm:p-8 md:border-l md:border-t-0">
          <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">{t("paySummary")}</h3>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{title}</p>
          <dl className="mt-5 space-y-2.5">
            <Row label={t("payValidFor")}>
              {option.recurring
                ? t(monthly ? "payEveryMonth" : "payEveryYear")
                : plan.lifetime
                ? t("permanentValid")
                : t("payDays", { days: plan.duration })}
            </Row>
            <Row label={t("payPrice")}>{show(option.regularPrice ?? option.price)}</Row>
            {option.discount && option.regularPrice && (
              <Row label={t("payInviteDiscount", discountParams(option.discount))}>
                <span className="text-emerald-700 dark:text-emerald-400">−{show(Number(option.regularPrice) - Number(option.price))}</span>
              </Row>
            )}
            <div className="border-t border-slate-200 pt-3 dark:border-gray-700">
              <Row label={t("payDueToday")} strong>
                <span className="text-2xl">{show(option.price)}</span>
              </Row>
              {option.currency === "USD" && (
                <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">{t("taxMayApply")}</p>
              )}
            </div>
          </dl>
          <p className="mt-4 text-sm leading-6 text-slate-700 dark:text-slate-200">
            {option.recurring
              ? t(monthly ? "payThenMonthly" : "payThenYearly", {
                  price: show(option.regularPrice ?? option.price),
                  date: nextPayment(option.recurring).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }),
                })
              : t("payOnce")}
          </p>
          <ul className="mt-5 space-y-2.5 border-t border-slate-200 pt-5 text-sm leading-5 text-slate-600 dark:border-gray-700 dark:text-slate-300">
            {promises.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-2.5">
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {text}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

interface ProgressProps {
  title: string;
  phase: keyof typeof PROGRESS & PaymentPhase;
  orderId?: string;
  activeUntil?: string;
  onPay: () => void;
  onReopen: () => void;
  onCheck: () => void;
  onBack: () => void;
  onStart: () => void;
  onDone: () => void;
  onRepriced: () => void;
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
  repriced: { step: 0, icon: ExclamationTriangleIcon, tone: "warn", title: "payRepricedTitle", text: "payRepricedText" },
  paid: { step: 3, icon: CheckIcon, tone: "good", title: "payPaidTitle", text: "payPaidText" },
} as const;
const TONES = {
  busy: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300",
  warn: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300",
  bad: "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300",
  good: "bg-emerald-500 text-white",
};

function PaymentProgress({ title: planTitle, phase, orderId, activeUntil, onPay, onReopen, onCheck, onBack, onStart, onDone, onRepriced }: ProgressProps) {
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
          {t(text, { email: SUPPORT_EMAIL, plan: planTitle })}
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
        ) : phase === "repriced" ? (
          <button type="button" onClick={onRepriced} className={PRIMARY}>{t("payRepricedShow")}</button>
        ) : phase === "failed" || phase === "error" ? (
          <>
            <button type="button" onClick={onPay} className={PRIMARY}>{t("payTryAgain")}</button>
            <button type="button" onClick={onBack} className={SECONDARY}>{t("payOtherWay")}</button>
          </>
        ) : phase === "timeout" ? (
          <button type="button" onClick={onDone} className={PRIMARY}>{t("payViewPlans")}</button>
        ) : (
          <>
            {phase === "blocked" && (
              <button type="button" onClick={onReopen} className={PRIMARY}>{t("payReopen")}</button>
            )}
            {phase === "unpaid" && (
              <button type="button" onClick={onPay} className={PRIMARY}>{t("payTryAgain")}</button>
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
