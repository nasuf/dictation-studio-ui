import React, { useEffect, useState } from "react";
import { Button, Input, message } from "antd";
import { CopyOutlined, GiftOutlined, LinkOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { api } from "@/api/api";
import { InviteSummary } from "@/utils/type";
import { discountParams, inviteLink } from "@/utils/invite";
import { formatTimestamp } from "@/utils/util";

// Apply an invite code before the first payment (on the upgrade page)
export const ApplyInviteCode: React.FC<{ onApplied: () => void; className?: string }> = ({
  onApplied,
  className = "",
}) => {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [applying, setApplying] = useState(false);

  const apply = async () => {
    if (!code.trim()) return;
    setApplying(true);
    try {
      const response = await api.bindInviteCode(code);
      message.success(t("inviteAppliedMessage", discountParams(response.data.discount)), 6);
      setCode("");
      onApplied();
    } catch (error: any) {
      const key = `inviteRejected_${error?.response?.data?.reason}`;
      message.error(t(key, { defaultValue: t("inviteRejected_error") }));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className={`flex gap-2 ${className}`}>
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onPressEnter={apply}
        placeholder={t("inviteCodePlaceholder")}
        maxLength={8}
        prefix={<GiftOutlined />}
        className="invite-field"
      />
      <Button
        type="primary"
        loading={applying}
        disabled={!code.trim()}
        onClick={apply}
        className="auth-primary glass-press h-10 px-5 rounded-[10px] border-0 font-medium"
      >
        {t("inviteApply")}
      </Button>
    </div>
  );
};

const copy = (text: string, done: string) =>
  navigator.clipboard.writeText(text).then(
    () => message.success(done),
    () => message.error(text)
  );

// The user's invite code with what it gives friends and what it has earned, and the code applied to
// their own account (one is applied on the upgrade page)
const InviteCard: React.FC = () => {
  const { t } = useTranslation();
  const [summary, setSummary] = useState<InviteSummary | null>(null);

  useEffect(() => {
    api
      .getInvite()
      .then((response) => setSummary(response.data))
      .catch((error) => console.error("Error loading the invite code:", error));
  }, []);

  if (!summary) return null;

  const discount = discountParams(summary.discount);
  const rewardText =
    summary.reward === "none"
      ? t("inviteRewardNone", discount)
      : t(summary.reward === "ai" ? "inviteRewardAi" : "inviteRewardMembership", {
          ...discount,
          days: summary.rewardDays,
          monthlyDays: summary.rewardDaysMonthly,
        });
  const stats = [
    { label: t("inviteStatInvited"), value: summary.invited },
    { label: t("inviteStatPaid"), value: summary.paid },
    { label: t("inviteStatMembershipDays"), value: summary.membershipDays },
    { label: t("inviteStatAiDays"), value: summary.aiDays },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.15 }}
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6"
    >
      <h2 className="text-xl font-bold mb-1 text-gray-800 dark:text-white">{t("inviteFriends")}</h2>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        {rewardText}
        {summary.reward !== "none" && ` ${t("inviteRewardWhen", { days: summary.rewardAfterDays })}`}
      </p>

      <div className="flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">{t("inviteYourCode")}</div>
            <div className="text-2xl font-mono font-bold tracking-[0.2em] text-indigo-600 dark:text-indigo-300">
              {summary.code}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 ml-2">
            <Button size="small" icon={<CopyOutlined />} onClick={() => copy(summary.code, t("inviteCodeCopied"))}>
              {t("inviteCopyCode")}
            </Button>
            <Button
              size="small"
              icon={<LinkOutlined />}
              onClick={() => copy(inviteLink(summary.code), t("inviteLinkCopied"))}
            >
              {t("inviteCopyLink")}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 flex-1">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-gray-100 dark:bg-gray-700 rounded-xl p-3 text-center">
              <div className="text-xl font-bold text-gray-800 dark:text-white">{stat.value}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {summary.waiting > 0 && (
        <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
          {t("inviteRewardWaiting", { waiting: summary.waiting, date: formatTimestamp(summary.nextRewardAt, "date") })}
        </p>
      )}

      {/* A bound code that no longer discounts anything without having been used (the account became a
          member another way) says nothing */}
      {(summary.applied?.used || summary.applied?.discount) && (
        <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
          {summary.applied.discount
            ? t("inviteAppliedPending", { code: summary.applied.code, ...discountParams(summary.applied.discount) })
            : t("inviteAppliedUsed", { code: summary.applied.code })}
        </p>
      )}
    </motion.div>
  );
};

export default InviteCard;
