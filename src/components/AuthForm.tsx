import React, { useState, useEffect } from "react";
import { Button, Form, Input, message, Avatar, Modal, Tooltip } from "antd";
import {
  EditOutlined,
  GoogleOutlined,
  UserOutlined,
  MailOutlined,
  LockOutlined,
  ArrowRightOutlined,
  ArrowLeftOutlined,
  GiftOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { api, UI_HOST } from "@/api/api";
import { DEFAULT_EXPLANATION_LANGUAGE, ExplanationLanguage } from "@/hooks/useExplanationLanguage";
import ExplanationLanguageDropdown from "@/components/ExplanationLanguageDropdown";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/redux/store";
import { clearUser, setUser } from "@/redux/userSlice";
import { EMAIL_VERIFIED_KEY, INVITE_CODE_KEY } from "@/utils/const";
import { supabase } from "@/utils/supabaseClient";
import { motion, AnimatePresence } from "framer-motion";
import { AvatarGrid } from "@/components/dictation/video/Widget";
import { pickedUiLanguage, visitorUiLanguage } from "@/utils/uiLanguage";
import { signedInBefore, visitSource } from "@/utils/visit";
import { localStorageCleanup } from "@/utils/util";
import { encryptPasswordDeterministic } from "@/utils/encryption";
import { inviteCodeForLogin, normalizeInviteCode, pendingInviteCode, takeInviteResult } from "@/utils/invite";
import { authErrorKey, sendResetEmail, signUpOptions } from "@/utils/passwordAuth";
import { keepPendingSignUp, pendingSignUp, type PendingSignUp } from "@/utils/pendingSignUp";
import VerifyEmail from "@/components/VerifyEmail";

// Sign in and sign up: email and password or Google, with an avatar picked on sign-up, and a reset
// link for a forgotten password. Used by the login modal and the home page.
interface AuthFormProps {
  // After a Google redirect starts, or a sign-in succeeds. A sign-up stays, to say an email is on its way.
  onDone?: () => void;
  // Runs a moment after a sign-in; reloads the page by default
  afterSignIn?: () => void;
  // Where Google sends the user back to; the current page by default
  redirectPath?: string;
}

const VIEW_TEXT = {
  login: { title: "authWelcomeTitle", subtitle: "authWelcomeSubtitle" },
  register: { title: "authCreateTitle", subtitle: "authCreateSubtitle" },
  forgot: { title: "forgotPasswordTitle", subtitle: "forgotPasswordSubtitle" },
};

const AuthForm: React.FC<AuthFormProps> = ({ onDone, afterSignIn, redirectPath }) => {
  // Someone new gets the sign-up form
  const [isRegistering, setIsRegistering] = useState(() => !signedInBefore());
  // Asking for a reset link instead of signing in
  const [isForgot, setIsForgot] = useState(false);
  // Filled into the sign-in and reset forms when they open
  const [loginEmail, setLoginEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  // A new account whose email isn't confirmed yet
  const [pending, setPending] = useState(pendingSignUp);
  const signedIn = useSelector((state: RootState) => !!state.user.userInfo);
  const [avatar, setAvatar] = useState<string>("");
  const [isAvatarModalVisible, setIsAvatarModalVisible] = useState(false);
  const [avatarOptions, setAvatarOptions] = useState<string[]>([]);
  const [explanationLanguage, setExplanationLanguage] = useState<ExplanationLanguage>(DEFAULT_EXPLANATION_LANGUAGE);
  const [registerForm] = Form.useForm();
  // Folded behind a link unless the user came with an invite link
  const [showInviteCode, setShowInviteCode] = useState(() => !!pendingInviteCode());
  // The language tooltip stays hidden while its menu is open, which would sit on top of it
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const [languageTipOpen, setLanguageTipOpen] = useState(false);
  const maxAvatars = 100;
  const initialAvatarCount = 8;
  // DiceBear "Adventurer" avatars kept with the site (public/avatars), so sign-up loads nothing from
  // outside. Saved as a full address: the account keeps it and the apps show it too.
  const avatarUrl = (seed: number) => `${UI_HOST}/avatars/${seed}.svg`;
  const { t } = useTranslation();
  const dispatch = useDispatch();

  useEffect(() => {
    setAvatar(avatarUrl(Math.floor(Math.random() * maxAvatars)));
    const initialAvatars = Array.from({ length: initialAvatarCount }, (_, i) => avatarUrl(i));
    setAvatarOptions(initialAvatars);
  }, []);

  const waitForEmail = (next: PendingSignUp | null) => {
    keepPendingSignUp(next);
    setPending(next);
  };

  // Confirmed in another tab: this one is signed in too
  const confirmed = signedIn && !!pending;
  useEffect(() => {
    if (!confirmed) return;
    keepPendingSignUp(null);
    setPending(null);
    onDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed]);

  const handleRegister = async (values: any) => {
    setIsLoading(true);
    try {
      // New users: encrypt password deterministically for security
      // This ensures passwords are never transmitted in plain text
      const encryptedPassword = await encryptPasswordDeterministic(
        values.password,
        values.email,
      );

      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: encryptedPassword, // Use encrypted password
        options: {
          ...signUpOptions,
          // Kept with the account until its first login creates our user record
          data: {
            full_name: values.username,
            avatar_url: avatar,
            explanation_language: explanationLanguage,
            language: visitorUiLanguage(),
            source: visitSource(),
            // Applied at the first login, after the email is confirmed
            invite_code: normalizeInviteCode(values.inviteCode) ?? undefined,
          },
        },
      });

      // An email that already has an account: while emails need confirming Supabase answers with a
      // user without identities instead of an error, otherwise with user_already_exists
      if (error?.code === "user_already_exists" || (!error && data.user?.identities?.length === 0)) {
        message.warning(t("signUpEmailExists"), 8);
        setLoginEmail(values.email);
        setIsRegistering(false);
        return;
      }

      if (error) {
        message.error(error.message);
        return;
      }

      waitForEmail({ email: values.email, sentAt: Date.now() });
    } catch (error) {
      console.error("Registration error:", error);
      message.error(t("registerFormErrorMessage"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailLogin = async (values: any) => {
    setIsLoading(true);
    try {
      let loginSuccess = false;
      let userData = null;
      let unconfirmed = false;

      // Strategy 1: Try encrypted password first (for new users)
      try {
        const encryptedPassword = await encryptPasswordDeterministic(
          values.password,
          values.email,
        );

        const { data, error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: encryptedPassword,
        });
        unconfirmed = error?.code === "email_not_confirmed";

        if (!error && data.user) {
          loginSuccess = true;
          userData = data.user.user_metadata;
          console.log("Login successful with encrypted password");
        }
      } catch (encryptedLoginError) {
        console.log(
          "Encrypted password login failed, trying original password...",
        );
      }

      // Strategy 2: If encrypted password fails, try original password (for existing users)
      if (!loginSuccess) {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: values.email,
            password: values.password, // Original password
          });
          unconfirmed ||= error?.code === "email_not_confirmed";

          if (!error && data.user) {
            loginSuccess = true;
            userData = data.user.user_metadata;
            console.log(
              "Login successful with original password - migrating to encrypted password...",
            );

            // Migrate user to encrypted password
            try {
              const encryptedPassword = await encryptPasswordDeterministic(
                values.password,
                values.email,
              );

              // Update user password to encrypted version
              const { error: updateError } = await supabase.auth.updateUser({
                password: encryptedPassword,
              });

              if (!updateError) {
                console.log("Successfully migrated user to encrypted password");
              } else {
                console.warn(
                  "Failed to migrate user password:",
                  updateError.message,
                );
              }
            } catch (migrationError) {
              console.warn("Password migration failed:", migrationError);
              // Don't fail the login if migration fails
            }
          }
        } catch (originalLoginError) {
          console.log("Original password login also failed");
        }
      }

      // If both strategies failed
      if (!loginSuccess && unconfirmed) {
        waitForEmail({ email: values.email, sentAt: 0 });
        return;
      }
      if (!loginSuccess) {
        message.error(t("loginWrongPassword"));
        setIsLoading(false);
        return;
      }

      // Continue with successful login
      if (!userData) {
        message.error(t("loginFormErrorMessage"));
        setIsLoading(false);
        return;
      }

      try {
        const inviteCode = inviteCodeForLogin(userData.invite_code);
        const response = await api.login(
          userData.email,
          userData.full_name,
          userData.avatar_url,
          userData.explanation_language,
          inviteCode,
          pickedUiLanguage() ?? userData.language ?? visitorUiLanguage(),
          userData.source ?? visitSource(),
        );

        if (response.status === 200) {
          userInfoSetup(takeInviteResult(response.data.user, inviteCode, userData.invite_code));
          message.success(t("loginSuccessful"));
          onDone?.();

          // Delay so the success message shows before the page reloads
          setTimeout(afterSignIn ?? (() => window.location.reload()), 1000);
        } else {
          userInfoCleanup();
          message.error(t("loginFormErrorMessage"));
        }
      } catch (error) {
        userInfoCleanup();
        message.error(t("loginFormErrorMessage"));
      }
    } catch (error) {
      console.error("Login error:", error);
      message.error(t("loginFormErrorMessage"));
    } finally {
      setIsLoading(false);
    }
  };

  const userInfoCleanup = () => {
    localStorageCleanup();
    dispatch(clearUser());
  };

  const userInfoSetup = (user: any) => {
    localStorage.setItem(EMAIL_VERIFIED_KEY, "true");
    dispatch(setUser(user));
  };

  const handleAvatarEdit = () => {
    setIsAvatarModalVisible(true);
  };

  const loadMoreAvatars = () => {
    const newAvatars = Array.from({ length: maxAvatars - initialAvatarCount }, (_, i) =>
      avatarUrl(initialAvatarCount + i),
    );
    setAvatarOptions((prevOptions) => [...prevOptions, ...newAvatars]);
  };

  const handleAvatarSelect = (url: string) => {
    setAvatar(url);
    setIsAvatarModalVisible(false);
  };

  const handleGoogleLogin = async () => {
    // A code typed before choosing Google is kept like one from an invite link, for the first login
    const typedCode = isRegistering && normalizeInviteCode(registerForm.getFieldValue("inviteCode"));
    if (typedCode) localStorage.setItem(INVITE_CODE_KEY, typedCode);
    try {
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${UI_HOST}${redirectPath ?? window.location.pathname}`,
        },
      });
      onDone?.();
    } catch (error) {
      console.error("Google login failed:", error);
      message.error(t("loginFailedWithGoogle"));
    }
  };

  const handleSendResetEmail = async (values: { email: string }) => {
    setIsLoading(true);
    try {
      const { error } = await sendResetEmail(values.email);
      if (error) {
        message.error(t(authErrorKey(error, "resetLinkSendFailed")));
        return;
      }
      message.success(t("resetLinkSent", { email: values.email }), 10);
      setLoginEmail(values.email);
      setIsForgot(false);
    } catch (error) {
      console.error("Reset email error:", error);
      message.error(t("resetLinkSendFailed"));
    } finally {
      setIsLoading(false);
    }
  };

  const toggleForm = () => {
    setIsForgot(false);
    setIsRegistering(!isRegistering);
  };

  const view = isRegistering ? "register" : isForgot ? "forgot" : "login";
  const field = "auth-field";
  const primaryButton =
    "auth-primary glass-press h-12 rounded-xl text-base font-semibold border-0 shadow-lg shadow-indigo-500/30";
  // The email field of the sign-in and reset forms
  const emailItem = (
    <Form.Item
      name="email"
      rules={[
        {
          required: true,
          message: t("loginFormUsernameOrEmailPrompt"),
        },
        {
          type: "email",
          message: t("loginFormUsernameOrEmailPrompt"),
        },
      ]}
    >
      <Input
        className={field}
        prefix={<MailOutlined />}
        placeholder={t("loginFormUsernameOrEmailPrompt")}
        autoComplete="email"
      />
    </Form.Item>
  );

  if (pending) {
    const leave = (register: boolean) => {
      waitForEmail(null);
      setLoginEmail(pending.email);
      setIsForgot(false);
      setIsRegistering(register);
    };
    return (
      <VerifyEmail
        pending={pending}
        onSent={() => waitForEmail({ ...pending, sentAt: Date.now() })}
        onChangeEmail={() => leave(true)}
        onSignIn={() => leave(false)}
      />
    );
  }

  return (
    <>
      {/* Sign in / sign up switch: a glass pill that slides between the two */}
      <div className="relative grid grid-cols-2 p-1 mb-6 rounded-xl bg-gray-900/5 dark:bg-white/5 border border-gray-900/5 dark:border-white/10">
        {[false, true].map((register) => (
          <button
            key={String(register)}
            type="button"
            onClick={() => (register !== isRegistering ? toggleForm() : setIsForgot(false))}
            className={`relative z-10 h-9 rounded-lg text-sm font-medium transition-colors ${
              isRegistering === register
                ? "text-gray-900 dark:text-white"
                : "text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            {isRegistering === register && (
              <motion.span
                layoutId="auth-tab"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 rounded-lg bg-white dark:bg-gray-700/80 shadow-sm shadow-gray-900/10 border border-white/60 dark:border-white/10"
              />
            )}
            {register ? t("signUp") : t("signIn")}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="min-w-0">
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">
                {t(VIEW_TEXT[view].title)}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t(VIEW_TEXT[view].subtitle)}
              </p>
            </div>
            {/* The sign-up avatar sits beside the title; it keeps a random default and can be changed later */}
            {isRegistering && (
              <button
                type="button"
                onClick={handleAvatarEdit}
                className="group relative flex-shrink-0 rounded-full glass-press"
                title={t("chooseAvatar")}
                aria-label={t("chooseAvatar")}
              >
                <Avatar
                  src={avatar}
                  size={56}
                  className="border-2 border-white dark:border-gray-700 shadow transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] bg-indigo-500 text-white border-2 border-white dark:border-gray-800">
                  <EditOutlined />
                </span>
              </button>
            )}
          </div>

          {view !== "forgot" && (
            <>
              <Button
                icon={<GoogleOutlined />}
                onClick={handleGoogleLogin}
                block
                className="auth-social glass-press h-12 rounded-xl text-base font-medium"
              >
                {t(isRegistering ? "signUpWithGoogle" : "signInWithGoogle")}
              </Button>
              <div className="flex items-center gap-3 my-5 text-xs text-gray-400 dark:text-gray-500">
                <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                {t("authOr")}
                <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
              </div>
            </>
          )}

          {isRegistering ? (
            <Form
              form={registerForm}
              layout="vertical"
              onFinish={handleRegister}
              requiredMark={false}
              className="auth-form"
            >
              {/* Only what an account needs; the AI language keeps a default and can be changed
                  later in the profile */}
              <Form.Item
                name="username"
                rules={[
                  { required: true, message: t("registerFormUsernamePrompt") },
                ]}
              >
                <Input
                  className={field}
                  prefix={<UserOutlined />}
                  placeholder={t("registerFormUsernamePrompt")}
                  autoComplete="username"
                />
              </Form.Item>
              <Form.Item
                name="email"
                rules={[
                  { required: true, message: t("registerFormEmailPrompt") },
                  {
                    type: "email",
                    message: t("registerFormEmailInvalidPrompt"),
                  },
                ]}
              >
                <Input
                  className={field}
                  prefix={<MailOutlined />}
                  placeholder={t("registerFormEmailPrompt")}
                  autoComplete="email"
                />
              </Form.Item>
              <Form.Item
                name="password"
                rules={[
                  { required: true, message: t("registerFormPasswordPrompt") },
                  { min: 6, message: t("registerFormPasswordInvalidPrompt") },
                ]}
              >
                <Input.Password
                  className={field}
                  prefix={<LockOutlined />}
                  placeholder={t("registerFormPasswordPrompt")}
                  autoComplete="new-password"
                />
              </Form.Item>
              {showInviteCode && (
                <Form.Item
                  name="inviteCode"
                  initialValue={pendingInviteCode() ?? undefined}
                  rules={[
                    {
                      validator: (_, value) =>
                        !value || normalizeInviteCode(value)
                          ? Promise.resolve()
                          : Promise.reject(new Error(t("inviteCodeInvalid"))),
                    },
                  ]}
                >
                  <Input
                    className={field}
                    prefix={<GiftOutlined />}
                    placeholder={t("inviteCodeOptional")}
                    maxLength={8}
                    autoComplete="off"
                    autoFocus={!pendingInviteCode()}
                  />
                </Form.Item>
              )}
              <div className="flex items-center justify-between gap-3 mb-5 text-[13px]">
                {showInviteCode ? (
                  <span />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowInviteCode(true)}
                    className="inline-flex items-center gap-1.5 text-indigo-600 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors"
                  >
                    <GiftOutlined />
                    {t("haveInviteCode")}
                  </button>
                )}
                {/* The AI explanation language as a small chip; what it means is in the tooltip */}
                <Tooltip
                  placement="top"
                  open={languageTipOpen && !languageMenuOpen}
                  onOpenChange={setLanguageTipOpen}
                  title={
                    <>
                      <div className="font-medium">{t("explanationLanguage")}</div>
                      <div className="text-xs opacity-80">{t("explanationLanguageHint")}</div>
                    </>
                  }
                >
                  <span className="flex-shrink-0 inline-flex">
                    <ExplanationLanguageDropdown
                      value={explanationLanguage}
                      onChange={setExplanationLanguage}
                      placement="bottomRight"
                      icon={<RobotOutlined className="text-indigo-500 dark:text-indigo-300" />}
                      onOpenChange={setLanguageMenuOpen}
                      triggerClassName="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-gray-200 dark:border-white/10 bg-white/60 dark:bg-white/5 font-medium text-gray-700 dark:text-gray-200 hover:border-indigo-300 hover:text-indigo-600 dark:hover:border-indigo-400/50 dark:hover:text-indigo-300 transition-colors"
                    />
                  </span>
                </Tooltip>
              </div>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                block
                className={primaryButton}
              >
                {t("registerFormSubmitButtonText")}
                <ArrowRightOutlined />
              </Button>
            </Form>
          ) : isForgot ? (
            <Form
              layout="vertical"
              onFinish={handleSendResetEmail}
              requiredMark={false}
              initialValues={{ email: loginEmail }}
              className="auth-form"
            >
              {emailItem}
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                block
                className={primaryButton}
              >
                {t("sendResetLink")}
                <ArrowRightOutlined />
              </Button>
            </Form>
          ) : (
            <Form
              layout="vertical"
              onFinish={handleEmailLogin}
              onValuesChange={(changed) => "email" in changed && setLoginEmail(changed.email ?? "")}
              requiredMark={false}
              initialValues={{ email: loginEmail }}
              className="auth-form"
            >
              {emailItem}
              <Form.Item
                name="password"
                rules={[
                  { required: true, message: t("loginFormPasswordPrompt") },
                ]}
                className="!mb-2"
              >
                <Input.Password
                  className={field}
                  prefix={<LockOutlined />}
                  placeholder={t("loginFormPasswordPrompt")}
                  autoComplete="current-password"
                />
              </Form.Item>
              <div className="flex justify-end mb-4">
                <button
                  type="button"
                  onClick={() => setIsForgot(true)}
                  className="text-sm text-indigo-600 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors"
                >
                  {t("forgotPassword")}
                </button>
              </div>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                block
                className={primaryButton}
              >
                {t("loginFormSubmitButtonText")}
                <ArrowRightOutlined />
              </Button>
            </Form>
          )}

          {/* Back to sign in points left, toward its tab */}
          <button
            type="button"
            onClick={isForgot ? () => setIsForgot(false) : toggleForm}
            className="flex items-center gap-1.5 mx-auto mt-6 text-sm text-indigo-600 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors"
          >
            {isRegistering && <ArrowLeftOutlined className="text-xs" />}
            {t(isRegistering ? "haveAnAccount" : isForgot ? "backToSignIn" : "noAccount")}
          </button>
        </motion.div>
      </AnimatePresence>

      <Modal
        title={t("chooseAvatar")}
        open={isAvatarModalVisible}
        onCancel={() => setIsAvatarModalVisible(false)}
        maskClosable={false}
        footer={[
          avatarOptions.length === initialAvatarCount && (
            <Button
              key="load-more"
              onClick={loadMoreAvatars}
              className="dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
            >
              {t("loadMore")}
            </Button>
          ),
          <Button
            key="cancel"
            onClick={() => setIsAvatarModalVisible(false)}
            className="dark:bg-gray-700 dark:text-gray-200 dark:border-gray-600 dark:hover:bg-gray-600"
          >
            {t("cancel")}
          </Button>,
        ]}
      >
        <AvatarGrid className="custom-scrollbar">
          {avatarOptions.map((url, index) => (
            <Avatar
              key={index}
              size={64}
              src={url}
              onClick={() => handleAvatarSelect(url)}
              style={{ cursor: "pointer" }}
            />
          ))}
        </AvatarGrid>
      </Modal>
    </>
  );
};

export default AuthForm;
