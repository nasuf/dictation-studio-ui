import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { message } from "antd";
import {
  ArrowRightOutlined,
  BookOutlined,
  CaretRightFilled,
  PlaySquareOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { useReducedMotion } from "framer-motion";
import { supabase } from "@/utils/supabaseClient";
import { EMAIL_VERIFIED_KEY } from "@/utils/const";

const TITLE = "Dictation Studio";
const TYPE_MS = 150;
const WAVE_BARS = 36;
// The listening console's sample: a dictated line, graded the way the app grades answers
const SAMPLE = [
  { text: "Thanks", ok: true },
  { text: "to", ok: true },
  { text: "millions", ok: false },
  { text: "of", ok: true },
  { text: "years", ok: true },
  { text: "of", ok: true },
  { text: "evolution", ok: true },
];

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

// A waveform playing over a line being dictated, to show what the app does
const ListeningConsole: React.FC = () => (
  <div className="home-console" aria-hidden>
    <div className="home-console-top">
      <span className="home-play">
        <CaretRightFilled />
      </span>
      <div className="home-wave">
        {Array.from({ length: WAVE_BARS }, (_, i) => (
          <span
            key={i}
            style={
              {
                "--h": 0.3 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)),
                animationDelay: `${-i * 0.09}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <span className="home-time">00:12.40</span>
    </div>
    <div className="home-words">
      {SAMPLE.map((word, i) => (
        <span key={i} className="home-word" data-ok={word.ok} style={{ animationDelay: `${i * 0.3}s` }}>
          {word.text}
        </span>
      ))}
    </div>
  </div>
);

const HomePage: React.FC = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const [isSignUpPendingConfirmation, setIsSignUpPendingConfirmation] = useState(false);
  const [confirmationUrl, setConfirmationUrl] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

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

  // The spotlight and the glass's highlight follow the pointer. They read CSS variables set here once
  // a frame, so moving the mouse never re-renders the page.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      frame = 0;
      root.style.setProperty("--mx", `${x}px`);
      root.style.setProperty("--my", `${y}px`);
      const panel = panelRef.current;
      if (panel) {
        const rect = panel.getBoundingClientRect();
        panel.style.setProperty("--px", `${x - rect.left}px`);
        panel.style.setProperty("--py", `${y - rect.top}px`);
      }
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={rootRef} className="home">
      <div className="home-bg" aria-hidden>
        <div className="home-aurora home-aurora-a" />
        <div className="home-aurora home-aurora-b" />
        <div className="home-aurora home-aurora-c" />
        <div className="home-grid" />
        <div className="home-spotlight" />
      </div>

      <main className="home-stage">
        {/* Feature cards drifting behind the edges of the glass, blurred where it covers them */}
        <div className="home-float home-float-a" data-tone="violet" aria-hidden>
          <span className="home-float-icon">
            <RobotOutlined />
          </span>
          {t("aiInsights")}
        </div>
        <div className="home-float home-float-b" data-tone="cyan" aria-hidden>
          <span className="home-float-icon">
            <PlaySquareOutlined />
          </span>
          {t("videoDictation")}
        </div>
        <div className="home-float home-float-c" data-tone="indigo" aria-hidden>
          <span className="home-float-icon">
            <BookOutlined />
          </span>
          {t("wordCollection")}
        </div>

        <section ref={panelRef} className="home-panel">
          <span className="home-chip">
            <span className="home-chip-dot" />
            {t("homeEyebrow")}
          </span>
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

          <ListeningConsole />
        </section>
      </main>
    </div>
  );
};

export default HomePage;
