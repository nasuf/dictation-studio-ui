import type { ReactNode } from "react";
import { CheckIcon } from "@heroicons/react/24/outline";
import { Trans, useTranslation } from "react-i18next";
import { PLAN_TITLES } from "@/utils/const";
import { discountParams } from "@/utils/invite";
import { money, shownOption, yearlySaving, type Currency, type SalePlan } from "@/utils/plans";
import { formatTimestamp } from "@/utils/util";

interface CardProps {
  title: string;
  price: string;
  unit?: string;
  // The price before the invite code's discount
  regular?: string;
  // Short lines about the price
  notes?: ReactNode[];
  points: string[];
  tag?: { text: string; tone: "saving" | "offer" };
  highlighted?: boolean;
  children: ReactNode;
}

const TAG = {
  saving: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  offer: "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100",
};

function Card({ title, price, unit, regular, notes = [], points, tag, highlighted, children }: CardProps) {
  return (
    <li
      className={`relative flex flex-col rounded-2xl border bg-white p-5 dark:bg-gray-800 ${
        highlighted
          ? "border-green-500 shadow-lg ring-1 ring-green-500 dark:border-orange-500 dark:ring-orange-500"
          : "border-gray-200 shadow-sm dark:border-gray-700"
      }`}
    >
      {tag && (
        <span className={`absolute -top-3 right-4 rounded-full px-2.5 py-1.5 text-xs font-medium leading-none ${TAG[tag.tone]}`}>{tag.text}</span>
      )}
      <h3 className="font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5 text-slate-900 dark:text-white">
        <span className="text-4xl font-bold tabular-nums tracking-tight">{price}</span>
        {unit && <span className="text-sm text-slate-500 dark:text-slate-400">/ {unit}</span>}
        {regular && <s className="text-sm text-slate-500 dark:text-slate-400">{regular}</s>}
      </p>
      <div className="mt-1.5 min-h-[40px] text-sm leading-5 text-slate-600 dark:text-slate-300">
        {notes.map((note, index) => (
          <p key={index}>{note}</p>
        ))}
      </div>
      <ul className="mb-5 mt-4 space-y-2 border-t border-gray-100 pt-4 text-sm leading-5 text-slate-700 dark:border-gray-700 dark:text-slate-200">
        {points.map((point) => (
          <li key={point} className="flex gap-2">
            <CheckIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {point}
          </li>
        ))}
      </ul>
      <div className="mt-auto">{children}</div>
    </li>
  );
}

const BUTTON = "w-full rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition";
const FILLED = `${BUTTON} bg-green-600 text-white shadow-sm hover:bg-green-700 dark:bg-orange-600 dark:hover:bg-orange-700`;
const OUTLINED = `${BUTTON} border border-gray-300 text-slate-800 hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:text-white dark:hover:bg-gray-700`;
const STILL = `${BUTTON} bg-gray-100 text-slate-600 dark:bg-gray-700/60 dark:text-slate-300`;

interface Props {
  plans: SalePlan[];
  currency: Currency;
  // A lifetime member, who is sold the AI pack
  lifetime: boolean;
  // Neither a membership nor AI at the moment
  free: boolean;
  onSelect: (plan: SalePlan) => void;
}

/** The free plan and each plan on sale, with one price each. How to pay comes after choosing one. */
export default function PlanCards({ plans, currency, lifetime, free, onSelect }: Props) {
  const { t } = useTranslation();
  const month = plans.find((plan) => plan.duration === 30);

  return (
    <ul className="mx-auto grid max-w-5xl gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-4">
      <Card
        title={t("freePlan")}
        price={money(0, currency)}
        points={lifetime
          ? [t("planPointDictationKept"), t("planPointAiTrial")]
          : [t("planDictationFree"), t("planPointRepeat"), t("planPointAiTrial")]}
      >
        <p className={STILL}>{t(free ? "planCurrent" : "planIncluded")}</p>
      </Card>
      {plans.map((plan) => {
        const option = shownOption(plan.options, currency);
        const saving = plan.duration === 365 ? yearlySaving(month && shownOption(month.options, currency), option) : 0;
        const show = (amount: string | number) => money(amount, option!.currency);
        const once = plan.options.some((o) => !o.recurring);
        const renewing = plan.options.some((o) => o.recurring);
        const notes: ReactNode[] = [];
        if (option) {
          if (option.discount) notes.push(t("inviteDiscountTag", discountParams(option.discount)));
          if (option.endsAt && option.priceAfter) {
            notes.push(
              <Trans
                i18nKey="promoEndsOn"
                values={{ date: formatTimestamp(option.endsAt - 1, "date") }}
                components={{ d: <span className="whitespace-nowrap" /> }}
              />,
              t("promoPriceAfter", { price: show(option.priceAfter) })
            );
          } else if (plan.lifetime) {
            notes.push(t("planNoRenewal"));
          } else {
            if (plan.duration === 365) {
              notes.push(t("perMonthPrice", { price: show((Number(option.regularPrice ?? option.price) / 12).toFixed(2)) }));
            }
            notes.push(t(once && renewing ? "planOnceOrRenewing" : renewing ? "planRenewing" : "planOnce"));
          }
        }
        return (
          <Card
            key={`${plan.plan}:${plan.duration}`}
            title={t(PLAN_TITLES[`${plan.plan}:${plan.duration}`])}
            price={option ? show(option.price) : "–"}
            unit={option && !plan.lifetime ? t(plan.duration === 30 ? "monthUnit" : "oneYear") : undefined}
            regular={option?.regularPrice && show(option.regularPrice)}
            notes={notes}
            tag={saving
              ? { text: t("planSaving", { percent: saving }), tone: "saving" }
              : option?.endsAt
              ? { text: t("limitedTimeOffer"), tone: "offer" }
              : undefined}
            highlighted={plan.duration === 365}
            points={[
              ...(lifetime ? [] : [t(plan.lifetime ? "planPointDictationForever" : "planPointDictation")]),
              t(plan.lifetime ? "planPointAiForever" : "planPointAi"),
              ...(lifetime ? [t("planPointMembershipKept")] : []),
              ...(plan.lifetime && option?.endsAt ? [t("planNoRenewal")] : []),
            ]}
          >
            {option ? (
              <button type="button" className={plan.duration === 365 ? FILLED : OUTLINED} onClick={() => onSelect(plan)}>
                {t("selectPlan")}
              </button>
            ) : (
              <p className={STILL}>{t("planUnavailable")}</p>
            )}
          </Card>
        );
      })}
    </ul>
  );
}
