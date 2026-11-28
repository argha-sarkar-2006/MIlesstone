import { useCallback, useEffect, useState } from "react";
import { fetchDashboardOverview, type LiveDashboardOverviewData } from "../api";
import { useAuth } from "../auth/AuthContext";
import type { DashboardRole } from "../data/navigationData";
import { useLiveDashboard } from "../roles/LiveDashboardContext";

export function useDashboardOverview(role: DashboardRole) {
  const { status } = useAuth();
  const liveCtx = useLiveDashboard();
  const refreshTick = liveCtx?.refreshTick ?? 0;

  const [data, setData] = useState<LiveDashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (status !== "authenticated") {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardOverview(role);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard overview");
    } finally {
      setLoading(false);
    }
  }, [role, status]);

  useEffect(() => {
    void reload();
  }, [reload, refreshTick]);

  return {
    isLive: status === "authenticated",
    data,
    loading,
    error,
    reload,
  };
}
