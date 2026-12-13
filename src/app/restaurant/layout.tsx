import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { RestaurantShell } from "@/components/layout/restaurant-shell";
import { SupabaseSetupNotice } from "@/components/shared/supabase-setup-notice";
import type { BranchRecord, TenantRecord } from "@/types/database";

async function RestaurantLayoutInner({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg py-16 px-4">
        <SupabaseSetupNotice />
      </div>
    );
  }

  let context;
  try {
    context = await resolveTenantContext();
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("Unauthorized")) {
      redirect("/login?redirectTo=/restaurant");
    }
    redirect("/onboarding");
  }

  const supabase = await createClient();

  const [{ data: tenant }, { data: branches }, { data: profile }] =
    await Promise.all([
      supabase
        .from("tenants")
        .select("*")
        .eq("id", context.tenantId)
        .maybeSingle(),
      supabase
        .from("branches")
        .select("*")
        .eq("tenant_id", context.tenantId)
        .order("is_primary", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", context.userId)
        .maybeSingle(),
    ]);

  const typedTenant = tenant as TenantRecord | null;
  if (!typedTenant) {
    redirect("/onboarding");
  }

  if (!typedTenant.onboarding_completed && context.role === "owner") {
    redirect("/onboarding");
  }

  return (
    <RestaurantShell
      restaurantName={typedTenant.name}
      restaurantType={typedTenant.restaurant_type}
      onboardingCompleted={typedTenant.onboarding_completed}
      userFullName={profile?.full_name ?? ""}
      userEmail={profile?.email ?? ""}
      userRole={context.role}
      branches={(branches as BranchRecord[] | null) ?? []}
      activeBranchId={context.branchId}
    >
      {children}
    </RestaurantShell>
  );
}

export default function RestaurantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <RestaurantLayoutInner>{children}</RestaurantLayoutInner>
    </Suspense>
  );
}
