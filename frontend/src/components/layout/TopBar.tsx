import React from "react";
import { useAuth } from "../../auth/AuthContext";
import type { DashboardRole } from "../../data/navigationData";
import { Icon } from "../shared/Icons";

export function TopBar({
  activeRole,
  searchQuery,
  onSearchChange,
  searchInputRef,
  onOpenMenu,
  onOpenNotifications,
}: {
  activeRole: DashboardRole;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
}) {
  const { session, logout } = useAuth();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <Icon name="menu" size={17} />
        </button>

        <label className="search-box">
          <Icon name="search" size={14} />
          <input
            ref={searchInputRef}
            type="text"
            className="search-input"
            placeholder="Search escrows, milestones, disputes…"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          <span className="search-kbd">⌘K</span>
        </label>
      </div>

      <div className="topbar-right">
        <div className="topbar-workspace-label">
          <span className="live-topbar-badge">
            {session?.user.role ?? activeRole.toUpperCase()}
          </span>
          <span>
            {activeRole === "admin"
              ? "Admin workspace"
              : activeRole === "client"
                ? "Client workspace"
                : "Freelancer workspace"}
          </span>
        </div>

        <a
          href="/docs"
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary btn-sm"
          style={{ height: 30, fontSize: 11.5 }}
        >
          Swagger Docs
        </a>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ height: 30, fontSize: 11.5 }}
          onClick={() => void logout()}
        >
          Sign out
        </button>

        <button
          type="button"
          className="notif-btn"
          onClick={onOpenNotifications}
          aria-label="Notifications"
        >
          <Icon name="bell" size={17} />
          <span className="notif-dot" />
        </button>
      </div>
    </header>
  );
}
