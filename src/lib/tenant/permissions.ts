import {
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS,
  type Permission,
} from "@/lib/auth/roles";
import type { MembershipRole } from "@/types/database";

/**
 * Checks whether a given role grants a specific permission.
 */
export function hasPermission(
  role: MembershipRole,
  permission: Permission
): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Checks whether `role` meets or exceeds `minimumRole` in the hierarchy.
 */
export function hasMinimumRole(
  role: MembershipRole,
  minimumRole: MembershipRole
): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[minimumRole];
}

/**
 * Asserts that a role has the required permission, throwing an Error if not.
 */
export function assertPermission(
  role: MembershipRole,
  permission: Permission
): void {
  if (!hasPermission(role, permission)) {
    throw new Error(
      `Forbidden: role "${role}" lacks required permission "${permission}"`
    );
  }
}
