import React, { useEffect, useRef, useState } from "react";
import { Dropdown, Tooltip, message } from "antd";
import type { MenuProps } from "antd";
import {
  BarChartOutlined,
  BookOutlined,
  CheckOutlined,
  CrownOutlined,
  FileTextOutlined,
  GlobalOutlined,
  LoadingOutlined,
  MoonOutlined,
  PlaySquareOutlined,
  SunOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { motion, useReducedMotion } from "framer-motion";
import { useDispatch, useSelector } from "react-redux";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "@/api/api";
import { useLanguageToggle } from "@/hooks/useLanguageToggle";
import { UI_LANGUAGE_NAMES } from "@/utils/uiLanguage";
import { refreshReportGoal, useLatestReportGoal } from "@/hooks/useReportGoal";
import { goalText } from "@/utils/reportMetrics";
import { useReportBadge } from "@/hooks/useReportBadge";
import { REPORTS_PATH } from "@/utils/reportBadge";
import { RootState } from "@/redux/store";
import { clearUser } from "@/redux/userSlice";
import { USER_ROLE } from "@/utils/const";
import { supabase } from "@/utils/supabaseClient";
import { localStorageCleanup } from "@/utils/util";
import GlideHighlight from "@/components/GlideHighlight";
import { THEME_MODES, ThemeMode, useThemeMode } from "@/hooks/useThemeMode";

const COLLAPSED_KEY = "railCollapsed";

const SHORT: Record<string, string> = { en: "EN", zh: "简", zhTraditional: "繁", ja: "日", ko: "한", es: "ES", fr: "FR", de: "DE" };
const LANGUAGES = Object.entries(UI_LANGUAGE_NAMES).map(([key, label]) => ({ key, label, short: SHORT[key] }));

interface Props {
  // The user's saved interface language
  language: string;
  showLoginModal: () => void;
  onOpenReports: () => void;
  // Called with the new state when the user collapses or expands the rail
  onCollapsedChange?: (collapsed: boolean) => void;
  // On pages that need the width (dictation), the rail collapses itself on arrival; leaving
  // keeps it as it is
  compact?: boolean;
}

// One row of the rail: an icon, and its label when the rail is expanded. Collapsed rows show the
// label as a tooltip.
const RailRow = React.forwardRef<
  HTMLButtonElement,
  {
    icon: React.ReactNode;
    label: string;
    collapsed: boolean;
    active?: boolean;
    trailing?: React.ReactNode;
    // More than the label, for the tooltip
    hint?: string;
    onClick?: () => void;
    // A stop of the page guide (utils/guideTour.ts)
    "data-guide"?: string;
  } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ icon, label, collapsed, active = false, trailing, hint, onClick, className, ...rest }, ref) => {
  // Labels stay mounted and fade while the rail's width animates, so the icons never move
  return (
    <Tooltip title={hint ?? (collapsed ? label : undefined)} placement="right" overlayStyle={{ maxWidth: 360 }}>
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        aria-label={label}
        data-active={active}
        {...rest}
        // Dropdown and Tooltip pass their own class names; keep ours alongside
        className={`rail-row ${className ?? ""}`}
      >
        <span className="rail-row-icon">{icon}</span>
        <span className="rail-row-label" aria-hidden={collapsed}>
          {label}
        </span>
        {trailing && <span className="rail-row-trailing">{trailing}</span>}
      </button>
    </Tooltip>
  );
});

// Auto: a circle half light, half dark, as system appearance settings show it
const AutoThemeIcon: React.FC = () => (
  <span role="img" className="anticon">
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </svg>
  </span>
);

const THEME_ICONS: Record<ThemeMode, React.ReactNode> = {
  auto: <AutoThemeIcon />,
  light: <SunOutlined />,
  dark: <MoonOutlined />,
};
const THEME_LABELS: Record<ThemeMode, string> = { auto: "themeAuto", light: "themeLight", dark: "themeDark" };

// The desktop navigation: the app's sections at the top, the theme, interface language and
// account at the bottom. Collapses to a rail of icons.

const AppRail: React.FC<Props> = ({
  language,
  showLoginModal,
  onOpenReports,
  onCollapsedChange,
  compact = false,
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const reduceMotion = useReducedMotion();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const authStatus = useSelector((state: RootState) => state.user.authStatus);
  const unread = useReportBadge(authStatus === "authenticated" ? userInfo?.email : undefined);
  const latestGoal = useLatestReportGoal();
  // The mark comes when a report is written and goes when it is read; the count starts again
  const wasUnread = useRef(unread);
  useEffect(() => {
    if (wasUnread.current !== unread) refreshReportGoal();
    wasUnread.current = unread;
  }, [unread]);
  const goal = authStatus === "authenticated" ? latestGoal : null;
  const { toggleLanguage, chooseLanguage, currentLanguage } = useLanguageToggle();
  const theme = useThemeMode();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const sectionsRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  // Leaving a compact page keeps the rail as it is there (collapsed, unless the user opened it),
  // and remembers that, so a reload looks the same
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const wasCompactRef = useRef(compact);
  useEffect(() => {
    if (compact) setCollapsed(true);
    else if (wasCompactRef.current) localStorage.setItem(COLLAPSED_KEY, collapsedRef.current ? "1" : "0");
    wasCompactRef.current = compact;
  }, [compact]);

  // Follow the language saved on the user's account
  useEffect(() => {
    toggleLanguage(language);
  }, [language, toggleLanguage]);

  const logout = async () => {
    try {
      const response = await api.logout();
      if (response.status === 200) message.success(t("logoutSuccessful"));
      else message.error(t("logoutFailed"));
    } catch {
      message.error(t("logoutFailed"));
    } finally {
      dispatch(clearUser());
      localStorageCleanup();
      navigate("/");
      await supabase.auth.signOut();
    }
  };

  const path = location.pathname;
  const sections = [
    {
      key: "video",
      icon: <PlaySquareOutlined />,
      label: t("videoDictation"),
      to: "/dictation/video",
      active: path === "/" || path === "/dictation" || path.startsWith("/dictation/video"),
    },
    {
      key: "word",
      icon: <BookOutlined />,
      label: t("wordCollection"),
      to: "/dictation/word",
      active: path.startsWith("/dictation/word"),
    },
    {
      key: "progress",
      icon: <BarChartOutlined />,
      label: t("progress"),
      to: "/dictation/progress",
      active: path.startsWith("/dictation/progress"),
    },
    {
      key: "reports",
      icon: (
        <span className="relative inline-flex">
          <FileTextOutlined />
          {goal && !unread && (
            <svg aria-hidden="true" viewBox="0 0 32 32" className="pointer-events-none absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 -rotate-90">
              <circle cx="16" cy="16" r="14.5" fill="none" strokeWidth="1.5" className="stroke-gray-300 dark:stroke-gray-600" />
              <circle cx="16" cy="16" r="14.5" fill="none" strokeWidth="2" strokeLinecap="round" pathLength={100} strokeDasharray={`${(goal.done / goal.total) * 100} 100`} className={goal.done ? "stroke-indigo-500" : "stroke-transparent"} />
            </svg>
          )}
          {unread && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-neutral-900" />
          )}
        </span>
      ),
      label: t("listeningReports"),
      to: REPORTS_PATH,
      active: path === REPORTS_PATH || path.startsWith(REPORTS_PATH + "/"),
    },
    {
      key: "upgrade",
      icon: <CrownOutlined />,
      label: t("upgradePlan"),
      to: "/profile/upgrade-plan",
      active: path.startsWith("/profile/upgrade-plan"),
    },
  ];

  const languageMenu: MenuProps = {
    selectedKeys: [currentLanguage],
    onClick: ({ key }) => chooseLanguage(key),
    items: LANGUAGES.map((lang) => ({
      key: lang.key,
      label: (
        <span className="flex items-center justify-between gap-6">
          {lang.label}
          {currentLanguage === lang.key && <CheckOutlined className="text-indigo-500" />}
        </span>
      ),
    })),
  };

  // One click moves to the next mode: auto, light, dark, and round again
  const nextTheme = () => theme.setMode(THEME_MODES[(THEME_MODES.indexOf(theme.mode) + 1) % THEME_MODES.length]);

  const userMenu: MenuProps = {
    items: [
      { key: "profile", label: t("userProfile"), onClick: () => navigate("/profile/information") },
      ...(userInfo?.role === USER_ROLE.ADMIN
        ? [{ key: "admin", label: t("adminPanel"), onClick: () => navigate("/admin/user") }]
        : []),
      {
        key: "recommend",
        label: t("channelRecommendation"),
        onClick: () => navigate("/profile/channel-recommendation"),
      },
      { key: "feedback", label: t("feedback"), onClick: () => navigate("/profile/feedback") },
      { key: "reward", label: t("supportDeveloper"), onClick: () => navigate("/profile/reward-developer") },
      { type: "divider" as const },
      { key: "logout", label: t("logout"), danger: true, onClick: logout },
    ],
  };

  const currentLanguageInfo = LANGUAGES.find((lang) => lang.key === currentLanguage) ?? LANGUAGES[0];

  return (
    <motion.nav
      initial={false}
      animate={{ width: collapsed ? 68 : 232 }}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 38 }}
      className="app-rail"
      data-collapsed={collapsed}
    >
      <div className="flex items-center gap-2 h-12 px-1.5 mb-4">
        <Tooltip title={t(collapsed ? "expandSidebar" : "collapseSidebar")} placement="right">
          <button
            type="button"
            onClick={() => {
              setCollapsed(!collapsed);
              // A choice made on a compact page only lasts while on it
              if (!compact) localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
              onCollapsedChange?.(!collapsed);
            }}
            aria-label={t(collapsed ? "expandSidebar" : "collapseSidebar")}
            className="rail-icon-btn"
          >
            <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
              <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
              <path d="M9.5 4.5v15" />
            </svg>
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={() => navigate("/dictation/video")}
          tabIndex={collapsed ? -1 : 0}
          className="rail-brand"
        >
          Dictation Studio
        </button>
      </div>

      <div ref={sectionsRef} className="glide-list relative flex flex-col gap-1">
        <GlideHighlight containerRef={sectionsRef} itemSelector=".rail-row" activeSelector='.rail-row[data-active="true"]' />
        {sections.map((section) => (
          <RailRow
            key={section.key}
            data-guide={`rail-${section.key}`}
            icon={section.icon}
            label={section.label}
            collapsed={collapsed}
            active={section.active}
            aria-current={section.active ? "page" : undefined}
            aria-label={section.key === "reports" && unread ? t("reportsUnread") : section.label}
            hint={section.key !== "reports" ? undefined : unread ? t("reportsUnread") : goal ? t(...goalText(goal)) : undefined}
            onClick={section.key === "reports" ? onOpenReports : () => navigate(section.to)}
          />
        ))}
      </div>

      <div ref={settingsRef} className="glide-list relative mt-auto flex flex-col gap-1 pt-4">
        <GlideHighlight containerRef={settingsRef} itemSelector=".rail-row" activeSelector='.rail-row[data-active="true"]' />
        <RailRow
          icon={THEME_ICONS[theme.mode]}
          label={t(THEME_LABELS[theme.mode])}
          collapsed={collapsed}
          onClick={nextTheme}
          title={theme.mode === "auto" ? t("themeAutoHint") : undefined}
          trailing={
            <span className="rail-theme-steps" aria-hidden>
              {THEME_MODES.map((mode) => (
                <span key={mode} className="rail-theme-step" data-on={theme.mode === mode}>
                  {THEME_ICONS[mode]}
                </span>
              ))}
            </span>
          }
        />
        <Dropdown menu={languageMenu} trigger={["click"]} placement="topLeft" rootClassName="rail-dropdown">
          <RailRow
            icon={<GlobalOutlined />}
            label={currentLanguageInfo.label}
            collapsed={collapsed}
          />
        </Dropdown>
        {authStatus === "restoring" ? (
          <RailRow
            icon={<LoadingOutlined className="text-indigo-500" />}
            label={t("loading")}
            collapsed={collapsed}
            disabled
          />
        ) : userInfo ? (
          <Dropdown menu={userMenu} trigger={["click"]} placement="topLeft" rootClassName="rail-dropdown">
            <RailRow
              icon={<img src={userInfo.avatar} alt="" className="w-7 h-7 rounded-full object-cover" />}
              label={userInfo.username || userInfo.email}
              collapsed={collapsed}
            />
          </Dropdown>
        ) : (
          <RailRow icon={<UserOutlined />} label={t("login")} collapsed={collapsed} onClick={showLoginModal} />
        )}
      </div>
    </motion.nav>
  );
};

export default AppRail;
