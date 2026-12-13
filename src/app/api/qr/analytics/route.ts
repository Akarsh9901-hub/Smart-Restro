import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";

export async function GET(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "orders:read");

    const branchId = new URL(request.url).searchParams.get("branchId");
    const supabase = await createClient();

    let eventsQuery = supabase
      .from("qr_scan_events")
      .select("branch_id, table_id, session_hash, scanned_date")
      .eq("tenant_id", context.tenantId);

    if (branchId && branchId !== "all") {
      eventsQuery = eventsQuery.eq("branch_id", branchId);
    }

    const [{ data: events }, { data: branches }, { data: tables }] =
      await Promise.all([
        eventsQuery,
        supabase
          .from("branches")
          .select("id, name")
          .eq("tenant_id", context.tenantId),
        supabase
          .from("restaurant_tables")
          .select("id, table_number")
          .eq("tenant_id", context.tenantId),
      ]);

    const scanList = events ?? [];
    const uniqueSessions = new Set(scanList.map((e) => e.session_hash)).size;

    const dailyMap = new Map<string, number>();
    const branchMap = new Map<string, number>();
    const tableMap = new Map<string, number>();

    for (const ev of scanList) {
      dailyMap.set(ev.scanned_date, (dailyMap.get(ev.scanned_date) ?? 0) + 1);
      branchMap.set(ev.branch_id, (branchMap.get(ev.branch_id) ?? 0) + 1);
      tableMap.set(ev.table_id, (tableMap.get(ev.table_id) ?? 0) + 1);
    }

    const branchNameMap = new Map((branches ?? []).map((b) => [b.id, b.name]));
    const tableNumMap = new Map(
      (tables ?? []).map((t) => [t.id, t.table_number])
    );

    return NextResponse.json({
      totalScans: scanList.length,
      uniqueSessions,
      dailyScans: Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
      branchScans: Array.from(branchMap.entries()).map(([id, count]) => ({
        branchId: id,
        branchName: branchNameMap.get(id) ?? "Unknown",
        count,
      })),
      tableScans: Array.from(tableMap.entries()).map(([id, count]) => ({
        tableId: id,
        tableNumber: tableNumMap.get(id) ?? "Unknown",
        count,
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load QR analytics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
