import { NextResponse, type NextRequest } from "next/server";
import { generateSecureQrToken } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { updateTableSchema } from "@/lib/validation/qr-schema";

export async function PATCH(
  request: NextRequest,
  contextParams: { params: Promise<{ tableId: string }> }
) {
  try {
    const { tableId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "branch:manage");

    const body = await request.json();
    const parsed = updateTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid table update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const updatePayload: Record<string, unknown> = {};
    if (input.branchId !== undefined) updatePayload.branch_id = input.branchId;
    if (input.tableNumber !== undefined)
      updatePayload.table_number = input.tableNumber.trim();
    if (input.tableName !== undefined)
      updatePayload.table_name = input.tableName?.trim() || null;
    if (input.capacity !== undefined) updatePayload.capacity = input.capacity;
    if (input.section !== undefined)
      updatePayload.section = input.section?.trim() || null;
    if (input.isActive !== undefined) {
      updatePayload.is_active = input.isActive;
      updatePayload.status = input.isActive ? "available" : "inactive";
    }

    const supabase = await createClient();
    const { data: table, error } = await supabase
      .from("restaurant_tables")
      .update(updatePayload)
      .eq("id", tableId)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .maybeSingle();

    if (error) {
      const msg =
        error.code === "23505"
          ? "Another table with this number already exists in the branch."
          : error.message;
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    const { data: qrCode } = await supabase
      .from("qr_codes")
      .select("*")
      .eq("table_id", table.id)
      .eq("tenant_id", context.tenantId)
      .neq("status", "revoked")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return NextResponse.json({
      table: { ...table, qr_code: qrCode ?? null },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update table";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(
  request: NextRequest,
  contextParams: { params: Promise<{ tableId: string }> }
) {
  // Generates an initial QR code for a table that doesn't have an active/disabled QR
  try {
    const { tableId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "branch:manage");

    const supabase = await createClient();
    const origin = new URL(request.url).origin;

    const { data: table } = await supabase
      .from("restaurant_tables")
      .select("*")
      .eq("id", tableId)
      .eq("tenant_id", context.tenantId)
      .maybeSingle();

    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }

    // Revoke any existing non-revoked QR for this table first
    await supabase
      .from("qr_codes")
      .update({
        status: "revoked",
        is_active: false,
        revoked_at: new Date().toISOString(),
      })
      .eq("table_id", table.id)
      .eq("tenant_id", context.tenantId)
      .neq("status", "revoked");

    const token = generateSecureQrToken();
    const { data: qrCode, error } = await supabase
      .from("qr_codes")
      .insert({
        tenant_id: context.tenantId,
        branch_id: table.branch_id,
        table_id: table.id,
        code_token: token,
        target_url: `${origin}/q/${token}`,
        status: "active",
        is_active: true,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      { table: { ...table, qr_code: qrCode } },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate QR code";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
