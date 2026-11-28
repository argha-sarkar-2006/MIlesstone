import { useCallback, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { AppShell } from "../components/layout/AppShell";
import { ActionModal } from "../components/views/ActionModal";
import type { DashboardRole } from "../data/navigationData";
import { useRoleNavigation } from "../navigation/roleNavigation";
import { LiveDashboardProvider } from "./LiveDashboardContext";
import type { RolePageAction, RolePageComponent } from "./roleTypes";

type Props = { role: DashboardRole; pages: Record<string, RolePageComponent> };

export function RoleApplication({ role, pages }: Props) {
  const { status } = useAuth();
  const { activePage, navigate } = useRoleNavigation(role);
  const Page = pages[activePage] ?? pages.overview;
  const [searchQuery, setSearchQuery] = useState("");
  const [modal, setModal] = useState<RolePageAction | null>(null);
  const [toast, setToast] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3500);
  };

  return (
    <LiveDashboardProvider value={{ role, activePage, refreshTick, triggerRefresh }}>
      <AppShell
        activeRole={role}
        activeNav={activePage}
        onNavChange={navigate}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenNotifications={() => navigate("notifications")}
      >
        <Page
          searchQuery={searchQuery}
          onNavigate={navigate}
          onAction={setModal}
          onToast={showToast}
        />
      </AppShell>
      <ActionModal
        modal={modal}
        onClose={() => setModal(null)}
        onConfirm={(actionName: string) => {
          const wasLive = status === "authenticated" && Boolean(modal?.liveKind);
          setModal(null);
          showToast(wasLive ? actionName : actionName + " previewed — no live transaction was sent.");
        }}
      />
      {toast && <div className="toast" role="status">{toast}</div>}
    </LiveDashboardProvider>
  );
}
