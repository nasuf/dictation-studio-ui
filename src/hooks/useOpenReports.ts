import { createContext, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { REPORTS_PATH } from "@/utils/reportBadge";

// Links in report popovers share the rail's save-before-navigation behavior.
export const OpenReportsContext = createContext<(() => void) | null>(null);

export function useOpenReports() {
  const open = useContext(OpenReportsContext);
  const navigate = useNavigate();
  return open ?? (() => navigate(REPORTS_PATH));
}
