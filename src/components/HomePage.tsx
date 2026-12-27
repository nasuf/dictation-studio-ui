import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { Avatar, message } from "antd";
import { ArrowRightOutlined, CheckOutlined, LoadingOutlined } from "@ant-design/icons";
import { useReducedMotion } from "framer-motion";
import { supabase } from "@/utils/supabaseClient";
import { EMAIL_VERIFIED_KEY } from "@/utils/const";
import { sitePage } from "@/utils/sitePages";
import { RootState } from "@/redux/store";
import AuthForm from "@/components/AuthForm";
import ResetPasswordCard from "@/components/ResetPassword";
import DictationDemo from "@/components/DictationDemo";
import LanguageMenu from "@/components/LanguageMenu";

const TITLE = "Dictation Studio";
const TYPE_MS = 150;

// Pages the server writes itself (server/articles.mjs), in English and Chinese, so plain links open them
const ARTICLES = [
  { path: "/guide/dictation", label: "homeGuide" },
  { path: "/about", label: "homeAbout" },
  { path: "/pricing", label: "homePricing" },
  { path: "/terms", label: "homeTerms" },
  { path: "/privacy", label: "homePrivacy" },
  { path: "/refunds", label: "homeRefunds" },
];

// Types the title one letter at a time, then leaves a blinking underscore, as in the logo. The full
// title sits invisibly underneath, so the line keeps its final width while it types. With reduced
// motion it's there at once.
const TypewriterTitle: React.FC<{ text: string }> = ({ text }) => {
  const reduceMotion = useReducedMotion();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (reduceMotion) {
      setCount(text.length);
      return;
    }
    if (count >= text.length) return;
    const timer = setTimeout(() => setCount((n) => n + 1), TYPE_MS);
    return () => clearTimeout(timer);
  }, [count, text.length, reduceMotion]);

  return (
    <h1 className="home-title" aria-label={text}>
      <span className="home-title-ghost" aria-hidden>
        {text}
      </span>
      <span className="home-title-text" aria-hidden>
        {text.slice(0, count)}
        <span className="home-caret" data-done={count >= text.length} />
      </span>
    </h1>
  );
};

const HomePage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const authStatus = useSelector((state: RootState) => state.user.authStatus);
  const [isSignUpPendingConfirmation, setIsSignUpPendingConfirmation] = useState(false);
  const [confirmationUrl, setConfirmationUrl] = useState("");

  useEffect(() => {
    const queryParams = new URLSearchParams(location.search);
    const confirmationUrl = queryParams.get("confirmation_url");

    if (location.pathname.includes("/signup-confirmation") && confirmationUrl) {
      setIsSignUpPendingConfirmation(true);
      setConfirmationUrl(confirmationUrl);
    }
    if (location.pathname.includes("/signup-success")) {
      setIsSignUpPendingConfirmation(false);
      message.success(t("signupSuccess"));
    }
  }, [location, t]);

  // The reset email's link signs in as well, so this comes before the signed-in card
  const isResettingPassword = location.pathname === "/reset-password";

  // The glass card: set a new password, confirm the email, sign in or up, or, once signed in, go
  // straight to practice
  let card: React.ReactNode;
  if (isResettingPassword) {
    card = <ResetPasswordCard />;
  } else if (isSignUpPendingConfirmation) {
    card = (
      <div className="home-card-center">
        <p className="home-card-text">{t("confirmEmailText")}</p>
        <button
          type="button"
          className="home-cta"
          onClick={() => {
            localStorage.setItem(EMAIL_VERIFIED_KEY, "true");
            supabase.auth.refreshSession();
            window.open(confirmationUrl, "_blank");
          }}
        >
          {t("confirmEmail")}
          <ArrowRightOutlined />
        </button>
      </div>
    );
  } else if (authStatus === "restoring") {
    card = (
      <div className="home-card-center" aria-busy>
        <LoadingOutlined className="text-2xl text-indigo-500" />
      </div>
    );
  } else if (userInfo) {
    card = (
      <div className="home-card-center">
        <Avatar src={userInfo.avatar} size={72} className="home-avatar" />
        <p className="home-card-title">
          {t("authWelcomeTitle")}, {userInfo.username || userInfo.email}
        </p>
        <Link to="/dictation/video" className="home-cta">
          {t("startDictation")}
          <ArrowRightOutlined />
        </Link>
      </div>
    );
  } else {
    // After an email sign-in, open the video list; the full load picks up the new session
    card = (
      <AuthForm
        afterSignIn={() => window.location.assign("/dictation/video")}
        redirectPath="/dictation/video"
      />
    );
  }

  return (
    <div className="home">
      <div className="home-bg" aria-hidden>
        <div className="home-aurora home-aurora-a" />
        <div className="home-aurora home-aurora-b" />
      </div>

      {/* Small and in the corner: the title already says the name, so no alt text either */}
      <img src="/favicon.svg" alt="" className="absolute left-8 top-7 w-9 h-9" />

      <LanguageMenu className="!absolute right-8 top-6 z-10" />

      <main className="home-stage relative">
        <section className="home-intro">
          <TypewriterTitle text={TITLE} />
          <p className="home-lead">{t("homePageDescription")}</p>
          <ul className="home-facts">
            {["homeFactLanguages", "homeFactFree"].map((key) => (
              <li key={key}>
                <CheckOutlined aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
          <DictationDemo />
          {!userInfo && !isSignUpPendingConfirmation && !isResettingPassword && (
            <Link to="/dictation/video" className="home-link">
              {t("homeBrowseFirst")}
              <ArrowRightOutlined />
            </Link>
          )}
        </section>

        <section className="home-card">{card}</section>

        <nav className="absolute inset-x-0 bottom-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 text-sm">
          {ARTICLES.map(({ path, label }, index) => (
            <React.Fragment key={path}>
              {index > 0 && <span className="h-3 w-px bg-slate-300 dark:bg-slate-600" aria-hidden />}
              <a
                href={sitePage(path, i18n.language)}
                hrefLang={i18n.language.startsWith("zh") ? "zh-CN" : "en"}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                {t(label)}
              </a>
            </React.Fragment>
          ))}
        </nav>
      </main>
    </div>
  );
};

export default HomePage;
