import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { hasPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import {
  BranchManager,
  type TenantMemberOption,
} from "@/components/dashboard/branch-manager";
import type { BranchRecord } from "@/types/database";

async function BranchesContent() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const context = await resolveTenantContext();
  const supabase = await createClient();

  const [{ data: branches }, { data: memberships }] = await Promise.all([
    supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true }),
    supabase
      .from("memberships")
      .select("user_id, role")
      .eq("tenant_id", context.tenantId)
      .eq("is_active", true),
  ]);

  const userIds = (memberships ?? []).map((m) => m.user_id);
  const { data: profiles } =
    userIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", userIds)
      : { data: [] };

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p])
  );

  const members: TenantMemberOption[] = (memberships ?? []).map((m) => {
    const profile = profileMap.get(m.user_id);
    return {
      userId: m.user_id,
      role: m.role,
      fullName: profile?.full_name ?? "",
      email: profile?.email ?? "",
    };
  });

  return (
    <BranchManager
      initialBranches={(branches as BranchRecord[] | null) ?? []}
      members={members}
      canManageBranches={hasPermission(context.role, "branch:manage")}
    />
  );
}

export default function BranchesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <BranchesContent />
    </Suspense>
  );
}
