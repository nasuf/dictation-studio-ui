import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { message } from "antd";
import { ArrowRightOutlined } from "@ant-design/icons";
import { useReducedMotion } from "framer-motion";
import { supabase } from "@/utils/supabaseClient";
import { EMAIL_VERIFIED_KEY } from "@/utils/const";

const TITLE = "Dictation Studio";
const TYPE_MS = 150;

// Types the title one letter at a time, then leaves a blinking caret. The full title sits invisibly
// underneath, so the line keeps its final width while it types. With reduced motion it's there at once.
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
  const { t } = useTranslation();
  const location = useLocation();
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

  return (
    <div className="home">
      <div className="home-bg" aria-hidden>
        <div className="home-aurora home-aurora-a" />
        <div className="home-aurora home-aurora-b" />
      </div>

      <main className="home-stage">
        <section className="home-panel">
          <TypewriterTitle text={TITLE} />

          {isSignUpPendingConfirmation ? (
            <>
              <p className="home-lead">Please confirm your email to complete registration</p>
              <button
                type="button"
                className="home-cta"
                onClick={() => {
                  localStorage.setItem(EMAIL_VERIFIED_KEY, "true");
                  supabase.auth.refreshSession();
                  window.open(confirmationUrl, "_blank");
                }}
              >
                Confirm Email
                <ArrowRightOutlined />
              </button>
            </>
          ) : (
            <>
              <p className="home-lead">{t("homePageDescription")}</p>
              <Link to="/dictation/video" className="home-cta">
                {t("startDictation")}
                <ArrowRightOutlined />
              </Link>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default HomePage;
