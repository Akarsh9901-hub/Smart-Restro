import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { hasPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { QrManagementClient } from "@/components/qr/qr-management-client";
import type { BranchRecord } from "@/types/database";
import type { QrCodeRecord, TableWithQr } from "@/types/qr";

async function QrManagementContent() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const context = await resolveTenantContext();
  const supabase = await createClient();

  const [
    { data: tenant },
    { data: branches },
    { data: tables },
    { data: qrCodes },
    { data: scanEvents },
  ] = await Promise.all([
    supabase
      .from("tenants")
      .select("name, logo_url")
      .eq("id", context.tenantId)
      .single(),
    supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .eq("is_active", true)
      .order("is_primary", { ascending: false }),
    supabase
      .from("restaurant_tables")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("table_number", { ascending: true }),
    supabase
      .from("qr_codes")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .neq("status", "revoked")
      .order("created_at", { ascending: false }),
    supabase
      .from("qr_scan_events")
      .select("session_hash")
      .eq("tenant_id", context.tenantId),
  ]);

  const qrByTable = new Map<string, QrCodeRecord>();
  for (const qr of (qrCodes as QrCodeRecord[] | null) ?? []) {
    if (qr.table_id && !qrByTable.has(qr.table_id)) {
      qrByTable.set(qr.table_id, qr);
    }
  }

  const enrichedTables: TableWithQr[] = (tables ?? []).map((t) => ({
    ...t,
    qr_code: qrByTable.get(t.id) ?? null,
  }));

  const uniqueSessions = new Set(
    (scanEvents ?? []).map((e) => e.session_hash)
  ).size;

  return (
    <QrManagementClient
      initialTables={enrichedTables}
      branches={(branches as BranchRecord[] | null) ?? []}
      restaurantName={tenant?.name ?? "Restaurant"}
      logoUrl={tenant?.logo_url ?? null}
      uniqueSessionsCount={uniqueSessions}
      canManage={hasPermission(context.role, "branch:manage")}
    />
  );
}

export default function QrManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <QrManagementContent />
    </Suspense>
  );
}
