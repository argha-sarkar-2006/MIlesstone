import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import type { AuthSessionData } from "./api";
import { LoginPage } from "./components/auth/LoginPage";
import type { DashboardRole } from "./data/navigationData";
import AdminApp from "./roles/admin/index";
import ClientApp from "./roles/client/index";
import FreelancerApp from "./roles/freelancer/index";
import "./styles/tokens.css";
import "./styles/layout.css";
import "./styles/components.css";

function allowedRoleFromSession(session: AuthSessionData): DashboardRole {
  const isPlatformAdmin = session.platformRoles.some((g) => g.role === "SUPER_ADMIN");
  if (session.user.role === "ADMIN" || isPlatformAdmin) return "admin";
  if (session.user.role === "FREELANCER") return "freelancer";
  return "client";
}

function RootRouter() {
  const { status, session } = useAuth();
  const role: DashboardRole | null =
    status === "authenticated" && session ? allowedRoleFromSession(session) : null;

  useEffect(() => {
    if (!role) return;
    const expectedPrefix = `/${role}`;
    const path = window.location.pathname.replace(/\/$/, "") || "/";
    if (path !== expectedPrefix && !path.startsWith(`${expectedPrefix}/`)) {
      window.history.replaceState({}, "", `${expectedPrefix}/overview`);
    }
    document.title =
      "MilestoneLock · " + (role === "admin" ? "Admin" : role === "client" ? "Client" : "Freelancer");
  }, [role]);

  if (status === "loading") {
    return (
      <div className="login-shell">
        <div className="card login-card" style={{ textAlign: "center" }}>
          Loading workspace…
        </div>
      </div>
    );
  }

  if (status !== "authenticated" || !role) {
    return <LoginPage />;
  }

  const DashboardApp = role === "client" ? ClientApp : role === "freelancer" ? FreelancerApp : AdminApp;
  return <DashboardApp />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider>
      <RootRouter />
    </AuthProvider>
  </React.StrictMode>
);
