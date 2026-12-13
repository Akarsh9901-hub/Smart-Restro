import type { MembershipRole } from "@/types/database";

export const ROLE_HIERARCHY: Record<MembershipRole, number> = {
  super_admin: 100,
  owner: 80,
  manager: 60,
  cashier: 40,
  waiter: 30,
  kitchen_staff: 20,
};

export type Permission =
  | "platform:manage_tenants"
  | "tenant:manage_settings"
  | "tenant:manage_billing"
  | "branch:manage"
  | "staff:manage"
  | "menu:read"
  | "menu:write"
  | "menu:import_ai"
  | "menu:publish"
  | "orders:read"
  | "orders:create"
  | "orders:update_status"
  | "kitchen:view"
  | "kitchen:update"
  | "payments:process"
  | "inventory:manage";

export const ROLE_PERMISSIONS: Record<MembershipRole, readonly Permission[]> = {
  super_admin: [
    "platform:manage_tenants",
    "tenant:manage_settings",
    "tenant:manage_billing",
    "branch:manage",
    "staff:manage",
    "menu:read",
    "menu:write",
    "menu:import_ai",
    "menu:publish",
    "orders:read",
    "orders:create",
    "orders:update_status",
    "kitchen:view",
    "kitchen:update",
    "payments:process",
    "inventory:manage",
  ],
  owner: [
    "tenant:manage_settings",
    "tenant:manage_billing",
    "branch:manage",
    "staff:manage",
    "menu:read",
    "menu:write",
    "menu:import_ai",
    "menu:publish",
    "orders:read",
    "orders:create",
    "orders:update_status",
    "kitchen:view",
    "kitchen:update",
    "payments:process",
    "inventory:manage",
  ],
  manager: [
    "branch:manage",
    "staff:manage",
    "menu:read",
    "menu:write",
    "menu:import_ai",
    "orders:read",
    "orders:create",
    "orders:update_status",
    "kitchen:view",
    "kitchen:update",
    "payments:process",
    "inventory:manage",
  ],
  cashier: [
    "menu:read",
    "orders:read",
    "orders:create",
    "orders:update_status",
    "payments:process",
  ],
  waiter: ["menu:read", "orders:read", "orders:create", "orders:update_status"],
  kitchen_staff: ["menu:read", "orders:read", "kitchen:view", "kitchen:update"],
};
