import React, { useEffect, useRef, useState } from "react";
import { Route, BrowserRouter as Router, Routes } from "react-router-dom";
import { Layout, message } from "antd";
import { I18nextProvider, useTranslation } from "react-i18next";
import { useDispatch, useSelector } from "react-redux";
import {
  clearUser,
  setUser,
  setIsLoginModalVisible,
} from "./redux/userSlice";
import i18n from "./utils/i18n";
import AppHeader from "@/components/Header";
import AppContent from "@/components/Content";
import AppFooter from "@/components/Footer";
import LoginModal from "@/components/LoginModal";
import { api } from "@/api/api";
import "../global.css";
import HomePage from "@/components/HomePage";
import { RootState } from "@/redux/store";
import { DEFAULT_LANGUAGE } from "@/utils/const";
import { supabase } from "@/utils/supabaseClient";
import PaymentSuccess from "@/components/PaymentSuccess";
import MobileBottomNavigation from "@/components/MobileBottomNavigation";
import MobileLoginPage from "@/components/MobileLoginPage";

const { Header, Content, Footer } = Layout;

const App: React.FC = () => {
  const isLoginModalVisible = useSelector(
    (state: RootState) => state.user.isLoginModalVisible
  );
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedMode = localStorage.getItem("darkMode");
    return savedMode ? JSON.parse(savedMode) : false;
  });
  const language = useSelector(
    (state: RootState) => state.user.userInfo?.language ?? DEFAULT_LANGUAGE
  );
  
  // Sider state management
  const [siderCollapsed, setSiderCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Mobile detection
  useEffect(() => {
    const checkScreenSize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setSiderCollapsed(mobile);
    };

    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  useEffect(() => {
    localStorage.setItem("darkMode", JSON.stringify(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);

  const toggleDarkMode = () => {
    setIsDarkMode(!isDarkMode);
  };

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
                const user = response.data.user;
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
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/signup-confirmation" element={<HomePage />} />
        <Route path="/signup-success" element={<HomePage />} />
        <Route path="/payment/success" element={<PaymentSuccess />} />
        <Route path="/mobile-login" element={<MobileLoginPage />} />
        <Route
          path="*"
          element={
            <Layout className="relative flex flex-col h-full overflow-hidden bg-transparent">
              <div className="ambient-backdrop" aria-hidden>
                <div className="ambient-blob w-[42vw] h-[42vw] -top-[12vw] -left-[8vw] bg-blue-300 dark:bg-blue-700" />
                <div
                  className="ambient-blob w-[36vw] h-[36vw] top-[30%] -right-[10vw] bg-purple-300 dark:bg-purple-700"
                  style={{ animationDelay: "-7s", animationDuration: "26s" }}
                />
                <div
                  className="ambient-blob w-[30vw] h-[30vw] -bottom-[10vw] left-[25%] bg-pink-200 dark:bg-indigo-800"
                  style={{ animationDelay: "-14s", animationDuration: "30s" }}
                />
              </div>
              <Header className="relative z-10 flex-shrink-0 p-0 h-auto leading-normal bg-transparent md:block hidden">
                <AppHeader
                  showLoginModal={() => dispatch(setIsLoginModalVisible(true))}
                  isDarkMode={isDarkMode}
                  toggleDarkMode={toggleDarkMode}
                  language={language}
                  onSiderToggle={() => setSiderCollapsed(!siderCollapsed)}
                />
              </Header>
              <Content className="relative z-[1] flex-grow overflow-hidden bg-transparent">
                <AppContent 
                  siderCollapsed={siderCollapsed}
                  setSiderCollapsed={setSiderCollapsed}
                  isMobile={isMobile}
                />
              </Content>
              {/* 大屏幕显示Footer */}
              <Footer className="relative z-[1] flex-shrink-0 p-0 bg-transparent md:block hidden">
                <AppFooter />
              </Footer>
              {/* 小屏幕底部导航 - 始终显示 */}
              <div className="relative z-10 md:hidden flex-shrink-0">
                <MobileBottomNavigation />
              </div>
              
              <LoginModal
                visible={isLoginModalVisible}
                onClose={() => dispatch(setIsLoginModalVisible(false))}
              />
            </Layout>
          }
        />
      </Routes>
      {/* <ChatBox /> */}
    </div>
  );
};

const AppWithProviders: React.FC = () => {
  return (
    <I18nextProvider i18n={i18n}>
      <Router>
        <App />
      </Router>
    </I18nextProvider>
  );
};

export default AppWithProviders;
