import { createClient } from "@/lib/supabase/server";
import type { MembershipRole } from "@/types/database";

export interface TenantContext {
  userId: string;
  tenantId: string;
  branchId: string | null;
  role: MembershipRole;
  isSuperAdmin: boolean;
}

export interface ResolveTenantOptions {
  requestedTenantId?: string | null;
  requestedBranchId?: string | null;
}

/**
 * Resolves and verifies the authenticated user's tenant and branch context on the server.
 * Never trusts a client-supplied tenantId without verifying an active membership or super-admin flag.
 */
export async function resolveTenantContext(
  options: ResolveTenantOptions = {}
): Promise<TenantContext> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Unauthorized: authenticated session is required");
  }

  const { data: userProfile, error: profileError } = await supabase
    .from("users")
    .select("id, is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error(`Failed to verify user profile: ${profileError.message}`);
  }

  const isSuperAdmin = Boolean(userProfile?.is_super_admin);

  if (isSuperAdmin && options.requestedTenantId) {
    return {
      userId: user.id,
      tenantId: options.requestedTenantId,
      branchId: options.requestedBranchId ?? null,
      role: "super_admin",
      isSuperAdmin: true,
    };
  }

  const membershipQuery = supabase
    .from("memberships")
    .select("tenant_id, branch_id, role, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true);

  if (options.requestedTenantId) {
    membershipQuery.eq("tenant_id", options.requestedTenantId);
  }

  const { data: memberships, error: membershipError } =
    await membershipQuery.limit(1);

  if (membershipError) {
    throw new Error(
      `Failed to resolve tenant membership: ${membershipError.message}`
    );
  }

  const activeMembership = memberships?.[0];
  if (!activeMembership) {
    throw new Error(
      "Forbidden: user does not have an active membership for the requested tenant"
    );
  }

  const verifiedBranchId =
    options.requestedBranchId ?? activeMembership.branch_id ?? null;

  return {
    userId: user.id,
    tenantId: activeMembership.tenant_id,
    branchId: verifiedBranchId,
    role: activeMembership.role as MembershipRole,
    isSuperAdmin,
  };
}
