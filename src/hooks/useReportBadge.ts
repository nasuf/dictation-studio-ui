import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "@/api/api";
import { leftDictation, reportBadgeWatcher, REPORTS_CHANGED } from "@/utils/reportBadge";

export function useReportBadge(email?: string) {
  const { pathname } = useLocation();
  const previousPath = useRef(pathname);
  const watcher = useRef<ReturnType<typeof reportBadgeWatcher>>();
  const [unreadFor, setUnreadFor] = useState<string>();

  useEffect(() => {
    setUnreadFor(undefined);
    if (!email) return;
    const badge = reportBadgeWatcher({
      load: async () => (await api.getReportBadge()).data,
      update: (unread) => setUnreadFor(unread ? email : undefined),
      visible: () => !document.hidden,
    });
    watcher.current = badge;
    document.addEventListener("visibilitychange", badge.foreground);
    window.addEventListener("focus", badge.foreground);
    window.addEventListener(REPORTS_CHANGED, badge.changed);
    return () => {
      document.removeEventListener("visibilitychange", badge.foreground);
      window.removeEventListener("focus", badge.foreground);
      window.removeEventListener(REPORTS_CHANGED, badge.changed);
      badge.dispose();
      watcher.current = undefined;
    };
  }, [email]);

  useEffect(() => {
    if (leftDictation(previousPath.current, pathname)) watcher.current?.changed();
    previousPath.current = pathname;
  }, [pathname]);

  return !!email && email === unreadFor;
}
