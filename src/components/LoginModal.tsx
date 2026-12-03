import React, { useState, useEffect } from "react";
import { Button, Form, Input, message, Avatar, Modal } from "antd";
import {
  CheckCircleFilled,
  EditOutlined,
  GoogleOutlined,
  UserOutlined,
  MailOutlined,
  LockOutlined,
  ArrowRightOutlined,
  AudioOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { api, UI_HOST } from "@/api/api";
import { useDispatch } from "react-redux";
import { clearUser, setUser } from "@/redux/userSlice";
import { EMAIL_VERIFIED_KEY } from "@/utils/const";
import { supabase } from "@/utils/supabaseClient";
import { motion, AnimatePresence } from "framer-motion";
import { AvatarGrid } from "@/components/dictation/video/Widget";
import { localStorageCleanup } from "@/utils/util";
import { encryptPasswordDeterministic } from "@/utils/encryption";

const FEATURES = ["authFeature1", "authFeature2", "authFeature3"];

// Interface definitions
interface LoginModalProps {
  visible: boolean;
  onClose: () => void;
}

const LoginModal: React.FC<LoginModalProps> = ({ visible, onClose }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [avatar, setAvatar] = useState<string>("");
  const [isAvatarModalVisible, setIsAvatarModalVisible] = useState(false);
  const [avatarOptions, setAvatarOptions] = useState<string[]>([]);
  const maxAvatars = 100;
  const initialAvatarCount = 8;
  const { t } = useTranslation();
  const dispatch = useDispatch();

  useEffect(() => {
    setAvatar(
      `https://api.dicebear.com/6.x/adventurer/svg?seed=${Math.random()}`
    );
    const initialAvatars = Array.from(
      { length: initialAvatarCount },
      (_, i) => `https://api.dicebear.com/6.x/adventurer/svg?seed=${i}`
    );
    setAvatarOptions(initialAvatars);
  }, []);

  const handleRegister = async (values: any) => {
    setIsLoading(true);
    try {
      // New users: encrypt password deterministically for security
      // This ensures passwords are never transmitted in plain text
      const encryptedPassword = await encryptPasswordDeterministic(
        values.password,
        values.email
      );

      const { error } = await supabase.auth.signUp({
        email: values.email,
        password: encryptedPassword, // Use encrypted password
        options: {
          emailRedirectTo: `${UI_HOST}/signup-success`,
          data: {
            full_name: values.username,
            avatar_url: avatar,
          },
        },
      });

      if (error) {
        message.error(error.message);
        return;
      }

      onClose();
      // display this warning message for 10 seconds
      message.success(
        t("registerSuccessful"),
        10 // Duration in seconds
      );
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

      // Strategy 1: Try encrypted password first (for new users)
      try {
        const encryptedPassword = await encryptPasswordDeterministic(
          values.password,
          values.email
        );

        const { data, error } = await supabase.auth.signInWithPassword({
          email: values.email,
          password: encryptedPassword,
        });

        if (!error && data.user) {
          loginSuccess = true;
          userData = data.user.user_metadata;
          console.log("Login successful with encrypted password");
        }
      } catch (encryptedLoginError) {
        console.log(
          "Encrypted password login failed, trying original password..."
        );
      }

      // Strategy 2: If encrypted password fails, try original password (for existing users)
      if (!loginSuccess) {
        try {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: values.email,
            password: values.password, // Original password
          });

          if (!error && data.user) {
            loginSuccess = true;
            userData = data.user.user_metadata;
            console.log(
              "Login successful with original password - migrating to encrypted password..."
            );

            // Migrate user to encrypted password
            try {
              const encryptedPassword = await encryptPasswordDeterministic(
                values.password,
                values.email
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
                  updateError.message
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
      if (!loginSuccess) {
        message.error("Invalid email or password");
        setIsLoading(false);
        return;
      }

      // Continue with successful login
      if (!userData) {
        message.error("Login data is missing");
        setIsLoading(false);
        return;
      }

      try {
        const response = await api.login(
          userData.email,
          userData.full_name,
          userData.avatar_url
        );

        if (response.status === 200) {
          userInfoSetup(response.data.user);
          message.success(t("loginSuccessful"));
          onClose();

          // Delay reload to allow animation to complete
          setTimeout(() => {
            window.location.reload();
          }, 1000);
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
    const newAvatars = Array.from(
      { length: maxAvatars - initialAvatarCount },
      (_, i) =>
        `https://api.dicebear.com/6.x/adventurer/svg?seed=${
          initialAvatarCount + i
        }`
    );
    setAvatarOptions((prevOptions) => [...prevOptions, ...newAvatars]);
  };

  const handleAvatarSelect = (avatarUrl: string) => {
    setAvatar(avatarUrl);
    setIsAvatarModalVisible(false);
  };

  const handleGoogleLogin = async () => {
    try {
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${UI_HOST}/dictation/video`,
        },
      });
      onClose();
    } catch (error) {
      console.error("Google login failed:", error);
      message.error(t("loginFailedWithGoogle"));
    }
  };

  const toggleForm = () => {
    setIsRegistering(!isRegistering);
  };

  const field = "auth-field";
  const primaryButton =
    "auth-primary glass-press h-12 rounded-xl text-base font-semibold border-0 shadow-lg shadow-indigo-500/30";

  return (
    <>
      <Modal
        open={visible}
        onCancel={onClose}
        footer={null}
        width={880}
        centered
        destroyOnHidden
        rootClassName="auth-modal"
      >
        <div className="flex min-h-[560px]">
          {/* Brand panel: liquid colour behind glass, hidden on small screens */}
          <div className="relative hidden md:flex w-[44%] flex-col justify-between overflow-hidden p-8 text-white">
            <div className="absolute inset-0 bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 dark:from-indigo-700 dark:via-violet-700 dark:to-fuchsia-700" />
            <div className="auth-liquid absolute -top-24 -left-20 w-72 h-72 rounded-full bg-sky-300/60" />
            <div
              className="auth-liquid absolute bottom-[-6rem] right-[-5rem] w-80 h-80 rounded-full bg-pink-300/50"
              style={{ animationDelay: "-6s" }}
            />
            <div className="absolute inset-0 backdrop-blur-2xl bg-white/5" />
            <div className="relative flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-white/20 border border-white/30 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
                <AudioOutlined className="text-lg" />
              </span>
              <span className="text-lg font-semibold tracking-tight">Dictation Studio</span>
            </div>
            <div className="relative">
              <h2 className="text-3xl font-bold leading-tight mb-3 text-white">{t("authHeadline")}</h2>
              <p className="text-white/80 leading-relaxed mb-6">{t("authTagline")}</p>
              <ul className="space-y-2.5">
                {FEATURES.map((key, index) => (
                  <motion.li
                    key={key}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.15 + index * 0.08, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2 bg-white/10 border border-white/20 backdrop-blur-md"
                  >
                    <CheckCircleFilled className="text-white/90" />
                    <span className="text-sm">{t(key)}</span>
                  </motion.li>
                ))}
              </ul>
            </div>
            <p className="relative text-xs text-white/60">© {new Date().getFullYear()} Dictation Studio</p>
          </div>

          {/* Form */}
          <div className="flex-1 flex flex-col px-6 py-8 sm:px-10 overflow-y-auto max-h-[90vh]">
            <div className="md:hidden flex items-center gap-2 mb-6 text-indigo-600 dark:text-indigo-300">
              <AudioOutlined className="text-lg" />
              <span className="font-semibold">Dictation Studio</span>
            </div>

            {/* Sign in / sign up switch: a glass pill that slides between the two */}
            <div className="relative grid grid-cols-2 p-1 mb-6 rounded-xl bg-gray-900/5 dark:bg-white/5 border border-gray-900/5 dark:border-white/10">
              {[false, true].map((register) => (
                <button
                  key={String(register)}
                  type="button"
                  onClick={() => register !== isRegistering && toggleForm()}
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
                key={isRegistering ? "register" : "login"}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              >
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">
                  {isRegistering ? t("authCreateTitle") : t("authWelcomeTitle")}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                  {isRegistering ? t("authCreateSubtitle") : t("authWelcomeSubtitle")}
                </p>

                {!isRegistering && (
                  <>
                    <Button
                      icon={<GoogleOutlined />}
                      onClick={handleGoogleLogin}
                      block
                      className="auth-social glass-press h-12 rounded-xl text-base font-medium"
                    >
                      {t("signInWithGoogle")}
                    </Button>
                    <div className="flex items-center gap-3 my-5 text-xs text-gray-400 dark:text-gray-500">
                      <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                      {t("OR")}
                      <span className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                    </div>
                  </>
                )}

                {isRegistering ? (
                  <Form layout="vertical" onFinish={handleRegister} requiredMark={false} className="auth-form">
                    <div className="flex justify-center mb-5">
                      <button
                        type="button"
                        onClick={handleAvatarEdit}
                        className="group relative rounded-full glass-press"
                        title={t("chooseAvatar")}
                      >
                        <Avatar
                          src={avatar}
                          size={84}
                          className="border-4 border-white dark:border-gray-700 shadow-lg transition-transform duration-300 group-hover:scale-105"
                        />
                        <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full flex items-center justify-center bg-indigo-500 text-white border-2 border-white dark:border-gray-800 shadow">
                          <EditOutlined />
                        </span>
                      </button>
                    </div>
                    <Form.Item
                      name="username"
                      rules={[{ required: true, message: t("registerFormUsernamePrompt") }]}
                    >
                      <Input className={field} prefix={<UserOutlined />} placeholder={t("registerFormUsernamePrompt")} />
                    </Form.Item>
                    <Form.Item
                      name="email"
                      rules={[
                        { required: true, message: t("registerFormEmailPrompt") },
                        { type: "email", message: t("registerFormEmailInvalidPrompt") },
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
                        className={field}
                        prefix={<LockOutlined />}
                        placeholder={t("registerFormConfirmPasswordPrompt")}
                        autoComplete="new-password"
                      />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={isLoading} block className={primaryButton}>
                      {t("registerFormSubmitButtonText")}
                      <ArrowRightOutlined />
                    </Button>
                  </Form>
                ) : (
                  <Form layout="vertical" onFinish={handleEmailLogin} requiredMark={false} className="auth-form">
                    <Form.Item
                      name="email"
                      rules={[
                        { required: true, message: t("loginFormUsernameOrEmailPrompt") },
                        { type: "email", message: t("loginFormUsernameOrEmailPrompt") },
                      ]}
                    >
                      <Input
                        className={field}
                        prefix={<MailOutlined />}
                        placeholder={t("loginFormUsernameOrEmailPrompt")}
                        autoComplete="email"
                      />
                    </Form.Item>
                    <Form.Item name="password" rules={[{ required: true, message: t("loginFormPasswordPrompt") }]}>
                      <Input.Password
                        className={field}
                        prefix={<LockOutlined />}
                        placeholder={t("loginFormPasswordPrompt")}
                        autoComplete="current-password"
                      />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={isLoading} block className={primaryButton}>
                      {t("loginFormSubmitButtonText")}
                      <ArrowRightOutlined />
                    </Button>
                  </Form>
                )}

                <button
                  type="button"
                  onClick={toggleForm}
                  className="block mx-auto mt-6 text-sm text-indigo-600 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors"
                >
                  {isRegistering ? t("haveAnAccount") : t("noAccount")}
                </button>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </Modal>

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
        className="dark:bg-gray-800 dark:text-gray-200"
      >
        <AvatarGrid className="custom-scrollbar">
          {avatarOptions.map((avatarUrl, index) => (
            <Avatar
              key={index}
              size={64}
              src={avatarUrl}
              onClick={() => handleAvatarSelect(avatarUrl)}
              style={{ cursor: "pointer" }}
            />
          ))}
        </AvatarGrid>
      </Modal>
    </>
  );
};

export default LoginModal;
