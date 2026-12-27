import { useEffect, useState } from "react";
import { MailOutlined } from "@ant-design/icons";
import { Button, message } from "antd";
import { useTranslation } from "react-i18next";
import { authErrorKey, resendSignUpEmail } from "@/utils/passwordAuth";
import { secondsUntilResend, type PendingSignUp } from "@/utils/pendingSignUp";

// Stays until the new account's email is confirmed or the user leaves it
export default function VerifyEmail({ pending, onSent, onChangeEmail, onSignIn }: {
  pending: PendingSignUp;
  onSent: () => void;
  onChangeEmail: () => void;
  onSignIn: () => void;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [sending, setSending] = useState(false);
  const wait = secondsUntilResend(pending.sentAt, now);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending.sentAt]);

  const resend = async () => {
    setSending(true);
    try {
      const { error } = await resendSignUpEmail(pending.email);
      if (error) message.error(t(authErrorKey(error, "verifyEmailFailed")));
      else {
        message.success(t("verifyEmailResent"));
        onSent();
      }
    } catch {
      message.error(t("verifyEmailFailed"));
    } finally {
      setSending(false);
    }
  };

  const link = "text-sm text-indigo-600 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors";
  return (
    <div className="my-auto flex flex-col items-center py-4 text-center" role="status">
      <span aria-hidden className="grid h-16 w-16 place-items-center rounded-2xl bg-indigo-500/10 text-3xl text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300">
        <MailOutlined />
      </span>
      <h3 className="mt-5 text-2xl font-bold text-gray-900 dark:text-white">{t("verifyEmailTitle")}</h3>
      <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">{t("verifyEmailSentTo")}</p>
      <p className="mt-1 max-w-full break-all text-base font-semibold text-gray-900 dark:text-white">{pending.email}</p>
      <p className="mt-3 max-w-sm text-sm leading-6 text-gray-600 dark:text-gray-300">{t("verifyEmailText")}</p>
      <Button block loading={sending} disabled={wait > 0} onClick={resend} className="auth-social glass-press mt-6 h-12 rounded-xl text-base font-medium">
        {wait > 0 ? t("verifyEmailResendIn", { seconds: wait }) : t("verifyEmailResend")}
      </Button>
      <div className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2">
        <button type="button" onClick={onChangeEmail} className={link}>{t("verifyEmailChange")}</button>
        <button type="button" onClick={onSignIn} className={link}>{t("verifyEmailSignIn")}</button>
      </div>
    </div>
  );
}
