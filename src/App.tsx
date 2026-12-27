import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Route, BrowserRouter as Router, Routes, useLocation } from "react-router-dom";
import { Layout, Spin, message } from "antd";
import { I18nextProvider, useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import {
  clearUser,
  setUser,
  setIsLoginModalVisible,
} from "./redux/userSlice";
import i18n, { openingLanguage } from "./utils/i18n";
import LoginModal from "@/components/LoginModal";
import AntdLocale from "@/components/AntdLocale";
import { api } from "@/api/api";
import "../global.css";
import HomePage from "@/components/HomePage";
import { RootState } from "@/redux/store";
import { supabase } from "@/utils/supabaseClient";
import { useThemeMode } from "@/hooks/useThemeMode";
import { DEFAULT_EXPLANATION_LANGUAGE } from "@/hooks/useExplanationLanguage";
import { inviteCodeForLogin, takeInviteResult } from "@/utils/invite";
import { pickedUiLanguage, visitorUiLanguage } from "@/utils/uiLanguage";
import { rememberSignIn, visitSource } from "@/utils/visit";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import WindowTooSmall from "@/components/WindowTooSmall";

const { Content } = Layout;

// The home page opens without the rest of the app
const AppContent = lazy(() => import("@/components/Content"));
const PaymentSuccess = lazy(() => import("@/components/PaymentSuccess"));

// The server names the page that was opened (server/pages.mjs); that title is only right for that address
const OPENED = { path: window.location.pathname, title: document.title };

const HTML_LANG: Record<string, string> = { zh: "zh-CN", zhTraditional: "zh-TW" };

const App: React.FC = () => {
  const isLoginModalVisible = useSelector(
    (state: RootState) => state.user.isLoginModalVisible
  );
  const dispatch = useDispatch();
  const { t, i18n: { language: uiLanguage } } = useTranslation();
  const { isDark: isDarkMode } = useThemeMode();
  const language = useSelector(
    ({ user }: RootState) =>
      user.userInfo?.language ?? (user.authStatus === "restoring" ? openingLanguage : visitorUiLanguage())
  );
  
  // Narrower than an iPad mini in portrait, or a phone held sideways
  const tooNarrow = useMediaQuery("(max-width: 743.98px)");
  const phoneLandscape = useMediaQuery("(pointer: coarse) and (max-height: 599.98px)");

  // Sider state management
  const [siderCollapsed, setSiderCollapsed] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);

  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pathname === OPENED.path ? OPENED.title : "Dictation Studio";
  }, [pathname]);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[uiLanguage] ?? uiLanguage;
  }, [uiLanguage]);

  const signedIn = useSelector((state: RootState) => !!state.user.userInfo);
  useEffect(() => {
    if (signedIn) rememberSignIn();
  }, [signedIn]);

  // Access token of the Supabase session we last exchanged for our own JWT
  const syncedSessionTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) {
          syncedSessionTokenRef.current = null;
          dispatch(clearUser());
          return;
        }
        // On page load Supabase restores the session before this listener is attached,
        // so a returning user only gets INITIAL_SESSION, not SIGNED_IN.
        if (
          (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
          session &&
          syncedSessionTokenRef.current !== session.access_token
        ) {
          syncedSessionTokenRef.current = session.access_token;
          const user_metadata = session.user.user_metadata;
          const app_metadata = session.user.app_metadata;
          const provider = app_metadata.provider;
          const emailVerified = localStorage.getItem("emailVerified");
          const userInfo = {
            email: user_metadata.email,
            avatar: user_metadata.avatar_url,
            username: user_metadata.full_name,
            // Picked at email sign-up, the default for Google; only used when this creates the account
            explanation_language:
              user_metadata.explanation_language ?? DEFAULT_EXPLANATION_LANGUAGE,
            // The interface as it was before signing up; only used when this creates the account
            language: pickedUiLanguage() ?? user_metadata.language ?? visitorUiLanguage(),
            source: user_metadata.source ?? visitSource(),
            // Typed at email sign-up, or from an invite link
            invite_code: inviteCodeForLogin(user_metadata.invite_code),
          };

          if (
            provider === "google" ||
            (provider === "email" && emailVerified)
          ) {
            try {
              const response = await api.updateUserInfo(
                userInfo,
                session.access_token
              );
              if (response.status === 200) {
                const user = takeInviteResult(
                  response.data.user,
                  userInfo.invite_code,
                  user_metadata.invite_code
                );
                dispatch(setUser(user));
              } else {
                throw new Error("Failed to update user info");
              }
            } catch {
              dispatch(clearUser());
              message.error(t("loginFailed"));
            }
          } else {
            // Email sign-up that hasn't been verified yet
            dispatch(clearUser());
          }
        }
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  return (
    <div className={`${isDarkMode ? "dark" : ""} h-screen flex flex-col overflow-hidden`}>
      <Suspense fallback={<div className="grid h-full place-items-center"><Spin size="large" /></div>}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/signup-confirmation" element={<HomePage />} />
        <Route path="/signup-success" element={<HomePage />} />
        <Route path="/reset-password" element={<HomePage />} />
        <Route path="/payment/success" element={<PaymentSuccess />} />
        <Route
          path="*"
          element={
            <Layout className="relative flex flex-col h-full overflow-hidden bg-transparent">
              <div className="ambient-backdrop" aria-hidden>
                <div className="ambient-blob w-[42vw] h-[42vw] -top-[12vw] -left-[8vw] bg-sky-200 dark:bg-neutral-600" />
                <div
                  className="ambient-blob w-[36vw] h-[36vw] top-[30%] -right-[10vw] bg-indigo-200 dark:bg-stone-600"
                  style={{ animationDelay: "-7s", animationDuration: "26s" }}
                />
                <div
                  className="ambient-blob w-[30vw] h-[30vw] -bottom-[10vw] left-[25%] bg-rose-100 dark:bg-zinc-700"
                  style={{ animationDelay: "-14s", animationDuration: "30s" }}
                />
              </div>
              <Content className="relative z-[1] flex-grow overflow-hidden bg-transparent">
                <AppContent
                  siderCollapsed={siderCollapsed}
                  setSiderCollapsed={setSiderCollapsed}
                  language={language}
                />
              </Content>
              
              <LoginModal
                visible={isLoginModalVisible}
                onClose={() => dispatch(setIsLoginModalVisible(false))}
              />
            </Layout>
          }
        />
      </Routes>
      </Suspense>
      {(tooNarrow || phoneLandscape) && <WindowTooSmall />}
    </div>
  );
};

const AppWithProviders: React.FC = () => {
  return (
    <I18nextProvider i18n={i18n}>
      <AntdLocale>
        <Router>
          <App />
        </Router>
      </AntdLocale>
    </I18nextProvider>
  );
};

export default AppWithProviders;
