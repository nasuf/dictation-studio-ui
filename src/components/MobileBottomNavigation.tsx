import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { HomeOutlined, UserOutlined, SettingOutlined } from "@ant-design/icons";
import { RootState } from "@/redux/store";
import { USER_ROLE } from "@/utils/const";

interface MobileBottomNavigationProps {
  className?: string;
}

const MobileBottomNavigation: React.FC<MobileBottomNavigationProps> = ({ className = "" }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const userInfo = useSelector((state: RootState) => state.user.userInfo);
  const authStatus = useSelector((state: RootState) => state.user.authStatus);

  // Base navigation items
  const baseNavItems = [
    {
      key: "home",
      label: t("home"),
      icon: <HomeOutlined className="text-lg" />,
      path: "/dictation",
      activeIcon: <HomeOutlined className="text-lg" />,
    },
    {
      key: "profile",
      label: t("profile"),
      icon: <UserOutlined className="text-lg" />,
      path: "/profile/information",
      activeIcon: <UserOutlined className="text-lg" />,
    },
  ];

  // Add admin tab if user is admin
  const navItems = [
    ...baseNavItems,
    ...(userInfo?.role === USER_ROLE.ADMIN ? [{
      key: "admin",
      label: t("admin"),
      icon: <SettingOutlined className="text-lg" />,
      path: "/admin/portal",
      activeIcon: <SettingOutlined className="text-lg" />,
    }] : [])
  ];

  const isActive = (path: string) => {
    if (path === "/dictation") {
      return location.pathname === "/" || location.pathname.startsWith("/dictation");
    }
    return location.pathname.startsWith(path);
  };

  const handleNavigation = (path: string) => {
    // Check if trying to access profile or admin without login
    if (authStatus === "restoring" && (path.startsWith("/profile") || path.startsWith("/admin"))) {
      return; // Wait until the saved login is restored
    }
    if ((path.startsWith("/profile") || path.startsWith("/admin")) && !userInfo) {
      navigate("/mobile-login");
      return;
    }
    
    // Check if trying to access admin without admin role
    if (path.startsWith("/admin") && userInfo?.role !== USER_ROLE.ADMIN) {
      return; // Silently ignore if not admin
    }
    
    navigate(path);
  };

  return (
    <div className={`glass-bar border-x-0 border-b-0 ${className}`}>
      <div className="flex items-center justify-around px-6 py-1 safe-area-inset-bottom">
        {navItems.map((item) => {
          const active = isActive(item.path);
          return (
            <button
              key={item.key}
              onClick={() => handleNavigation(item.path)}
              className={`glass-press flex flex-col items-center justify-center py-2.5 px-6 rounded-2xl transition-colors duration-300 ${
                active
                  ? "bg-blue-500/10 dark:bg-blue-400/15 text-blue-600 dark:text-blue-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-white/40 dark:hover:bg-white/5"
              }`}
            >
              <div className={`mb-1 transition-all duration-300 ${
                active ? "text-blue-600 dark:text-blue-400" : "text-gray-500 dark:text-gray-400"
              }`}>
                {active ? item.activeIcon : item.icon}
              </div>
              <span className={`text-xs font-medium transition-all duration-300 ${
                active ? "text-blue-600 dark:text-blue-400 font-semibold" : "text-gray-500 dark:text-gray-400"
              }`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default MobileBottomNavigation;