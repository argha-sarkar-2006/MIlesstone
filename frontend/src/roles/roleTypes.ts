import type { ReactElement } from "react";
import type { DashboardAction } from "../types/dashboard";

export type RolePageAction = DashboardAction;

export type RolePageProps = {
  searchQuery: string;
  onNavigate: (page: string) => void;
  onAction: (modal: RolePageAction) => void;
  onToast: (message: string) => void;
};

export type RolePageComponent = (props: RolePageProps) => ReactElement;
