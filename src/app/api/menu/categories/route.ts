import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { categoryInputSchema } from "@/lib/validation/catalog-schema";

export async function GET(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:read");

    const branchId = new URL(request.url).searchParams.get("branchId");
    const supabase = await createClient();

    let query = supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (branchId && branchId !== "all") {
      query = query.or(`branch_id.is.null,branch_id.eq.${branchId}`);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ categories: data ?? [] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load categories";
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
    assertPermission(context.role, "menu:write");

    const body = await request.json();
    const parsed = categoryInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid category details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createClient();

    if (input.branchId) {
      const { data: branch } = await supabase
        .from("branches")
        .select("id")
        .eq("id", input.branchId)
        .eq("tenant_id", context.tenantId)
        .maybeSingle();

      if (!branch) {
        return NextResponse.json(
          { error: "Selected branch does not belong to your restaurant" },
          { status: 400 }
        );
      }
    }

    const { data: category, error } = await supabase
      .from("categories")
      .insert({
        tenant_id: context.tenantId,
        branch_id: input.branchId ?? null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        image_url: input.imageUrl || null,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create category";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
