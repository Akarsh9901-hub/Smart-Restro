import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { isGeminiConfigured, isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { hasPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { MenuImporterClient } from "@/components/menu-importer/menu-importer-client";
import type { MenuImportJobRecord } from "@/types/menu";

async function MenuImporterContent() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const context = await resolveTenantContext();
  const supabase = await createClient();

  const [{ data: tenant }, { data: recentJobs }] = await Promise.all([
    supabase
      .from("tenants")
      .select("currency")
      .eq("id", context.tenantId)
      .single(),
    supabase
      .from("menu_import_jobs")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return (
    <MenuImporterClient
      recentJobs={(recentJobs as MenuImportJobRecord[] | null) ?? []}
      canPublish={hasPermission(context.role, "menu:publish")}
      currency={tenant?.currency ?? "INR"}
      geminiConfigured={isGeminiConfigured()}
    />
  );
}

export default function MenuImportPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <MenuImporterContent />
    </Suspense>
  );
}
