import { useState } from "react";
import { Modal, message } from "antd";
import { useTranslation } from "react-i18next";
import { api } from "@/api/api";
import { PRODUCT_CARDS } from "@/utils/const";
import type { WaffoSubscription } from "@/utils/type";
import { formatTimestamp } from "@/utils/util";

// Where buyers change their card or resume a cancelled subscription; they sign in with the email they paid with
const BUYER_PORTAL = "https://pancake.waffo.ai/consumer/portal/login";

interface Props {
  subscriptions: WaffoSubscription[];
  onChange: (subscriptions: WaffoSubscription[]) => void;
}

/** The user's renewing payments in USD: when the next one is due, and a way to stop them. */
export default function Subscriptions({ subscriptions, onChange }: Props) {
  const { t } = useTranslation();
  const [cancelling, setCancelling] = useState<WaffoSubscription | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  if (!subscriptions.length) return null;

  const cancel = async () => {
    setIsSaving(true);
    try {
      const response = await api.cancelWaffoSubscription(cancelling!.id);
      onChange(response.data.subscriptions);
      message.success(t("subscriptionCanceledSuccessfully"));
      setCancelling(null);
    } catch (error) {
      console.error("Error cancelling the subscription:", error);
      message.error(t("failedToCancelSubscription"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section aria-label={t("subscriptions")} className="max-w-3xl mx-auto mt-3 space-y-2">
      {subscriptions.map((subscription) => {
        const card = PRODUCT_CARDS[`${subscription.plan}:${subscription.duration}`];
        const date = subscription.periodEnd ? formatTimestamp(subscription.periodEnd, "date") : "–";
        return (
          <div
            key={subscription.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 dark:border-emerald-800/60 dark:bg-emerald-950/30"
          >
            <div className="min-w-[200px] flex-1 text-sm">
              <p className="font-semibold text-slate-900 dark:text-white">
                {t(card.title)} · ${subscription.price}/{t(card.duration)}
              </p>
              <p className={subscription.status === "past_due"
                ? "text-rose-700 dark:text-rose-300"
                : "text-slate-600 dark:text-slate-300"}
              >
                {subscription.status === "past_due"
                  ? t("subscriptionPastDue")
                  : t(subscription.status === "canceling" ? "subscriptionEnds" : "subscriptionRenews", { date })}
              </p>
            </div>
            <a
              href={BUYER_PORTAL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-indigo-700 underline underline-offset-4 dark:text-indigo-300"
            >
              {t(subscription.status === "canceling" ? "subscriptionResume" : "subscriptionChangeCard")}
            </a>
            {subscription.status !== "canceling" && (
              <button type="button" className="glass-btn !px-4 !py-1.5 text-sm" onClick={() => setCancelling(subscription)}>
                {t("cancelSubscription")}
              </button>
            )}
          </div>
        );
      })}
      <Modal
        open={cancelling !== null}
        title={t("cancelSubscriptionConfirm")}
        okText={t("cancelSubscription")}
        okButtonProps={{ danger: true }}
        cancelText={t("subscriptionKeep")}
        confirmLoading={isSaving}
        onOk={cancel}
        onCancel={() => !isSaving && setCancelling(null)}
        centered
      >
        <p className="dark:text-gray-300">
          {cancelling?.status === "past_due"
            ? t("cancelSubscriptionNow")
            : t("cancelSubscriptionKeeps", { date: formatTimestamp(cancelling?.periodEnd, "date") })}
        </p>
      </Modal>
    </section>
  );
}
