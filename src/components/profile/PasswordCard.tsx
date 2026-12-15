import React, { useEffect, useState } from "react";
import { Button, Form, Input, message } from "antd";
import { LockOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { supabase } from "@/utils/supabaseClient";
import { authErrorKey, checkPassword, sendResetEmail, setPassword } from "@/utils/passwordAuth";
import { NewPasswordForm } from "@/components/ResetPassword";

// Change the password of an account that signs in with email and password. Accounts that only use
// Google have no password, so they don't see it.
const PasswordCard: React.FC = () => {
  const { t } = useTranslation();
  // The email of the Supabase account when it has a password, null otherwise
  const [email, setEmail] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setEmail(user?.email && user.app_metadata.providers?.includes("email") ? user.email : null);
    });
  }, []);

  if (!email) return null;

  const save = async (values: { currentPassword?: string; password: string }) => {
    setSaving(true);
    try {
      const checkError = await checkPassword(email, values.currentPassword ?? "");
      if (checkError) {
        message.error(t(authErrorKey(checkError, "currentPasswordWrong")));
        return;
      }
      const { error } = await setPassword(email, values.password);
      if (error) {
        message.error(t(authErrorKey(error, "passwordUpdateFailed")));
        return;
      }
      message.success(t("passwordChanged"));
      setOpen(false);
    } catch (error) {
      console.error("Password change error:", error);
      message.error(t("passwordUpdateFailed"));
    } finally {
      setSaving(false);
    }
  };

  const sendReset = async () => {
    setSending(true);
    try {
      const { error } = await sendResetEmail(email);
      if (error) message.error(t(authErrorKey(error, "resetLinkSendFailed")));
      else message.success(t("resetLinkSent", { email }), 10);
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.12 }}
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold mb-1 text-gray-800 dark:text-white">{t("password")}</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("passwordCardHint")}</p>
        </div>
        {!open && (
          <Button icon={<LockOutlined />} onClick={() => setOpen(true)} className="glass-btn flex-shrink-0">
            {t("changePassword")}
          </Button>
        )}
      </div>

      {open && (
        <div className="max-w-sm mt-5">
          <NewPasswordForm onFinish={save} saving={saving} submitText={t("savePassword")}>
            <Form.Item
              name="currentPassword"
              rules={[{ required: true, message: t("currentPasswordPrompt") }]}
              className="!mb-2"
            >
              <Input.Password
                className="auth-field"
                prefix={<LockOutlined />}
                placeholder={t("currentPasswordPrompt")}
                autoComplete="current-password"
              />
            </Form.Item>
            <div className="flex justify-end mb-4">
              <Button type="link" size="small" loading={sending} onClick={sendReset} className="!px-0">
                {t("forgotPassword")}
              </Button>
            </div>
          </NewPasswordForm>
          <Button type="text" block onClick={() => setOpen(false)} className="mt-2">
            {t("cancel")}
          </Button>
        </div>
      )}
    </motion.div>
  );
};

export default PasswordCard;
