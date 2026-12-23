import {
  LayoutDashboard,
  Server,
  Users,
  Mail,
  Send,
  Palette,
  ScrollText,
  DatabaseBackup,
  UserCog,
  Settings,
  type LucideIcon,
} from "lucide-react";

import { hasRole, type Role } from "@/lib/roles";

/** The sidebar's sections, in order (#332). Dashboard sits above them. */
export const navGroups = ["Send", "Connect", "System"] as const;
export type NavGroup = (typeof navGroups)[number];

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** The section this page is listed under; none for Dashboard. */
  group?: NavGroup;
  /** The role needed to see this page (see lib/roles.ts). */
  minRole: Role;
}

// What you do every week comes first (Send), then what it runs on
// (Connect), then upkeep (System).
export const navItems: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, minRole: "viewer" },
  { to: "/newsletters", label: "Newsletters", icon: Send, minRole: "viewer", group: "Send" },
  { to: "/designs", label: "Designs", icon: Palette, minRole: "viewer", group: "Send" },
  { to: "/recipients", label: "Recipients", icon: Users, minRole: "editor", group: "Send" },
  { to: "/sources", label: "Sources", icon: Server, minRole: "viewer", group: "Connect" },
  { to: "/smtp", label: "Email servers", icon: Mail, minRole: "admin", group: "Connect" },
  { to: "/settings", label: "Settings", icon: Settings, minRole: "admin", group: "System" },
  { to: "/users", label: "Users", icon: UserCog, minRole: "admin", group: "System" },
  { to: "/backups", label: "Backups", icon: DatabaseBackup, minRole: "admin", group: "System" },
  { to: "/logs", label: "Logs", icon: ScrollText, minRole: "admin", group: "System" },
];

/**
 * Where to go after signing in, given the page that sent someone to the
 * sign-in screen. Signing out keeps the page you were on, so an editor
 * signing in after an admin signed out of Users would land on "No access";
 * a page their role can't open sends them to the dashboard instead.
 */
export function landingPath(from: string | undefined, role: string | undefined): string {
  if (!from) return "/";
  // Alerts had a page of their own before 0.14.0; it's part of Settings now.
  const path = from === "/notifications" ? "/settings" : from;
  const page = navItems.find((item) => item.to !== "/" && (path === item.to || path.startsWith(`${item.to}/`)));
  return page && !hasRole(role, page.minRole) ? "/" : from;
}
