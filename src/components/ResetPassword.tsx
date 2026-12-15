import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button, Form, Input, message } from "antd";
import { ArrowRightOutlined, LoadingOutlined, LockOutlined } from "@ant-design/icons";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/utils/supabaseClient";
import { EMAIL_VERIFIED_KEY } from "@/utils/const";
import { authErrorKey, setPassword } from "@/utils/passwordAuth";

// Where the reset email leads. Supabase reads the session from the link before this page mounts, so the
// page waits for it, then sets the new password.
const ResetPassword: React.FC = () => {
  const { t } = useTranslation();
  // undefined while the link is being read, null when it gave no session (used or expired)
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // getSession waits for the link to be read; a used or expired link signs out, so there's no session
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
  }, []);

  const save = async (values: { password: string }) => {
    if (!session?.user.email) return;
    setSaving(true);
    try {
      const { error } = await setPassword(session.user.email, values.password);
      if (error) {
        message.error(t(authErrorKey(error, "passwordUpdateFailed")));
        return;
      }
      message.success(t("passwordResetDone"));
      // The link reached the inbox, which confirms the email, so the full load signs in through the app
      // with the session it gave
      localStorage.setItem(EMAIL_VERIFIED_KEY, "true");
      setTimeout(() => window.location.assign("/dictation/video"), 1000);
    } catch (error) {
      console.error("Password reset error:", error);
      message.error(t("passwordUpdateFailed"));
    } finally {
      setSaving(false);
    }
  };

  let card: React.ReactNode;
  if (session === undefined) {
    card = (
      <div className="home-card-center" aria-busy>
        <LoadingOutlined className="text-2xl text-indigo-500" />
      </div>
    );
  } else if (!session) {
    card = (
      <div className="home-card-center">
        <p className="home-card-text">{t("resetLinkInvalid")}</p>
        <Link to="/" className="home-cta">
          {t("backToSignIn")}
          <ArrowRightOutlined />
        </Link>
      </div>
    );
  } else {
    card = (
      <>
        <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">{t("resetPasswordTitle")}</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          {t("resetPasswordSubtitle", { email: session.user.email })}
        </p>
        <NewPasswordForm onFinish={save} saving={saving} />
      </>
    );
  }

  return (
    <div className="home">
      <div className="home-bg" aria-hidden>
        <div className="home-aurora home-aurora-a" />
        <div className="home-aurora home-aurora-b" />
      </div>
      <main className="home-stage">
        <section className="home-card">{card}</section>
      </main>
    </div>
  );
};

// A new password typed twice; the rules match sign-up. Used here and on the profile page.
export const NewPasswordForm: React.FC<{
  onFinish: (values: { password: string }) => void;
  saving: boolean;
  // Fields shown above the new password, such as the current one
  children?: React.ReactNode;
  submitText?: string;
}> = ({ onFinish, saving, children, submitText }) => {
  const { t } = useTranslation();
  return (
    <Form layout="vertical" onFinish={onFinish} requiredMark={false} className="auth-form">
      {children}
      <Form.Item
        name="password"
        rules={[
          { required: true, message: t("newPasswordPrompt") },
          { min: 6, message: t("registerFormPasswordInvalidPrompt") },
        ]}
      >
        <Input.Password
          className="auth-field"
          prefix={<LockOutlined />}
          placeholder={t("newPasswordPrompt")}
          autoComplete="new-password"
        />
      </Form.Item>
      <Form.Item
        name="confirmPassword"
        dependencies={["password"]}
        rules={[
          { required: true, message: t("registerFormConfirmPasswordPrompt") },
          ({ getFieldValue }) => ({
            validator(_, value) {
              if (!value || getFieldValue("password") === value) return Promise.resolve();
              return Promise.reject(new Error(t("registerFormConfirmPasswordInvalidPrompt")));
            },
          }),
        ]}
      >
        <Input.Password
          className="auth-field"
          prefix={<LockOutlined />}
          placeholder={t("registerFormConfirmPasswordPrompt")}
          autoComplete="new-password"
        />
      </Form.Item>
      <Button
        type="primary"
        htmlType="submit"
        loading={saving}
        block
        className="auth-primary glass-press h-12 rounded-xl text-base font-semibold border-0 shadow-lg shadow-indigo-500/30"
      >
        {submitText ?? t("savePassword")}
        <ArrowRightOutlined />
      </Button>
    </Form>
  );
};

export default ResetPassword;
