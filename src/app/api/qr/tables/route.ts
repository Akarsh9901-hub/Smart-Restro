import { NextResponse, type NextRequest } from "next/server";
import { generateSecureQrToken } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import {
  bulkCreateTablesSchema,
  createTableSchema,
} from "@/lib/validation/qr-schema";

export async function GET(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "orders:read");

    const branchId = new URL(request.url).searchParams.get("branchId");
    const supabase = await createClient();

    let tablesQuery = supabase
      .from("restaurant_tables")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("table_number", { ascending: true });

    let qrQuery = supabase
      .from("qr_codes")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .neq("status", "revoked")
      .order("created_at", { ascending: false });

    if (branchId && branchId !== "all") {
      tablesQuery = tablesQuery.eq("branch_id", branchId);
      qrQuery = qrQuery.eq("branch_id", branchId);
    }

    const [{ data: tables, error: tErr }, { data: qrCodes, error: qErr }] =
      await Promise.all([tablesQuery, qrQuery]);

    if (tErr || qErr) {
      return NextResponse.json(
        { error: tErr?.message ?? qErr?.message ?? "Failed to load tables" },
        { status: 500 }
      );
    }

    const qrByTable = new Map<string, unknown>();
    for (const qr of qrCodes ?? []) {
      if (qr.table_id && !qrByTable.has(qr.table_id)) {
        qrByTable.set(qr.table_id, qr);
      }
    }

    const enriched = (tables ?? []).map((t) => ({
      ...t,
      qr_code: qrByTable.get(t.id) ?? null,
    }));

    return NextResponse.json({ tables: enriched });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load tables";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "branch:manage");

    const body = await request.json();
    const isBulk = typeof body?.count === "number";

    const supabase = await createClient();
    const origin = new URL(request.url).origin;

    if (isBulk) {
      const parsed = bulkCreateTablesSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid bulk table payload", details: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const input = parsed.data;
      if (
        context.role === "manager" &&
        context.branchId &&
        context.branchId !== input.branchId
      ) {
        return NextResponse.json(
          { error: "Forbidden: managers can only create tables in their assigned branch" },
          { status: 403 }
        );
      }

      const { data: branch } = await supabase
        .from("branches")
        .select("id")
        .eq("id", input.branchId)
        .eq("tenant_id", context.tenantId)
        .maybeSingle();

      if (!branch) {
        return NextResponse.json(
          { error: "Selected branch not found in your restaurant" },
          { status: 400 }
        );
      }

      const tableRows = Array.from({ length: input.count }, (_, idx) => {
        const num = String(input.startNumber + idx).padStart(
          input.padDigits,
          "0"
        );
        return {
          tenant_id: context.tenantId,
          branch_id: input.branchId,
          table_number: `${input.prefix}${num}`.trim(),
          table_name: null,
          capacity: input.capacity,
          section: input.section?.trim() || null,
          status: "available",
          is_active: true,
        };
      });

      const { data: insertedTables, error: insertError } = await supabase
        .from("restaurant_tables")
        .insert(tableRows)
        .select("*");

      if (insertError || !insertedTables) {
        const msg =
          insertError?.code === "23505"
            ? "One or more table numbers already exist in this branch."
            : insertError?.message ?? "Failed to create tables";
        return NextResponse.json({ error: msg }, { status: 400 });
      }

      let qrMap = new Map<string, unknown>();
      if (input.generateQr) {
        const qrRows = insertedTables.map((t) => {
          const token = generateSecureQrToken();
          return {
            tenant_id: context.tenantId,
            branch_id: input.branchId,
            table_id: t.id,
            code_token: token,
            target_url: `${origin}/q/${token}`,
            status: "active",
            is_active: true,
          };
        });

        const { data: insertedQrs, error: qrErr } = await supabase
          .from("qr_codes")
          .insert(qrRows)
          .select("*");

        if (qrErr) {
          return NextResponse.json({ error: qrErr.message }, { status: 400 });
        }

        qrMap = new Map((insertedQrs ?? []).map((q) => [q.table_id, q]));
      }

      return NextResponse.json(
        {
          tables: insertedTables.map((t) => ({
            ...t,
            qr_code: qrMap.get(t.id) ?? null,
          })),
        },
        { status: 201 }
      );
    }

    // Single table creation
    const parsed = createTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid table details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (
      context.role === "manager" &&
      context.branchId &&
      context.branchId !== input.branchId
    ) {
      return NextResponse.json(
        { error: "Forbidden: managers can only create tables in their assigned branch" },
        { status: 403 }
      );
    }

    const { data: branch } = await supabase
      .from("branches")
      .select("id")
      .eq("id", input.branchId)
      .eq("tenant_id", context.tenantId)
      .maybeSingle();

    if (!branch) {
      return NextResponse.json(
        { error: "Selected branch not found in your restaurant" },
        { status: 400 }
      );
    }

    const { data: table, error: tableError } = await supabase
      .from("restaurant_tables")
      .insert({
        tenant_id: context.tenantId,
        branch_id: input.branchId,
        table_number: input.tableNumber.trim(),
        table_name: input.tableName?.trim() || null,
        capacity: input.capacity,
        section: input.section?.trim() || null,
        status: "available",
        is_active: true,
      })
      .select("*")
      .single();

    if (tableError || !table) {
      const msg =
        tableError?.code === "23505"
          ? `Table "${input.tableNumber}" already exists in this branch.`
          : tableError?.message ?? "Failed to create table";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    let qrCode: unknown = null;
    if (input.generateQr) {
      const token = generateSecureQrToken();
      const { data: createdQr, error: qrErr } = await supabase
        .from("qr_codes")
        .insert({
          tenant_id: context.tenantId,
          branch_id: input.branchId,
          table_id: table.id,
          code_token: token,
          target_url: `${origin}/q/${token}`,
          status: "active",
          is_active: true,
        })
        .select("*")
        .single();

      if (qrErr) {
        return NextResponse.json({ error: qrErr.message }, { status: 400 });
      }
      qrCode = createdQr;
    }

    return NextResponse.json(
      { table: { ...table, qr_code: qrCode } },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create table";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
