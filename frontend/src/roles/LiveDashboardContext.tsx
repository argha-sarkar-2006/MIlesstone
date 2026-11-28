import React, { createContext, useContext } from "react";
import type { DashboardRole } from "../data/navigationData";

type LiveDashboardContextValue = {
  role: DashboardRole;
  activePage: string;
  refreshTick: number;
  triggerRefresh: () => void;
};

const LiveDashboardContext = createContext<LiveDashboardContextValue | null>(null);

export function LiveDashboardProvider({
  value,
  children,
}: {
  value: LiveDashboardContextValue;
  children: React.ReactNode;
}) {
  return <LiveDashboardContext.Provider value={value}>{children}</LiveDashboardContext.Provider>;
}

export function useLiveDashboard() {
  return useContext(LiveDashboardContext);
}
