import React, { useMemo } from "react";
import { ConfigProvider, theme } from "antd";
import { useThemeMode } from "@/hooks/useThemeMode";

// Admin pages share the app's accent, and their modals (rendered outside the page) carry a
// class so the admin glass styles in global.css reach them too. In dark mode antd's own
// dark palette gives the defaults (text, borders) the glass styles don't set. Select menus may
// grow wider than their field, so short fields in tables don't clip their options.
const ADMIN_MODAL = { className: "admin-glass-modal" };

const AdminScope: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isDark } = useThemeMode();
  const adminTheme = useMemo(
    () => ({
      algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: { colorPrimary: "#6366f1", borderRadius: 10 },
    }),
    [isDark]
  );
  return (
    <ConfigProvider theme={adminTheme} modal={ADMIN_MODAL} popupMatchSelectWidth={false}>
      <div className="admin-glass h-full">{children}</div>
    </ConfigProvider>
  );
};

export default AdminScope;
