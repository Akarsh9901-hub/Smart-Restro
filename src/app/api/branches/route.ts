import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { assertPermission, hasMinimumRole } from "@/lib/tenant/permissions";
import { createBranchSchema } from "@/lib/validation/branch-schema";

export async function GET() {
  try {
    const context = await resolveTenantContext();
    const supabase = await createClient();

    const { data: branches, error } = await supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ branches: branches ?? [] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load branches";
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
    if (!hasMinimumRole(context.role, "owner")) {
      return NextResponse.json(
        { error: "Forbidden: only restaurant owners can create new branches" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createBranchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid branch details",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createClient();

    if (input.managerUserId) {
      const { data: member } = await supabase
        .from("memberships")
        .select("user_id")
        .eq("tenant_id", context.tenantId)
        .eq("user_id", input.managerUserId)
        .eq("is_active", true)
        .maybeSingle();

      if (!member) {
        return NextResponse.json(
          { error: "Selected manager does not belong to this restaurant" },
          { status: 400 }
        );
      }
    }

    const { data: branch, error } = await supabase
      .from("branches")
      .insert({
        tenant_id: context.tenantId,
        name: input.name,
        code: input.code.toUpperCase(),
        address: input.address,
        city: input.city,
        state: input.state,
        postal_code: input.postalCode,
        country: input.country,
        phone: input.phone,
        email: input.email || null,
        manager_user_id: input.managerUserId ?? null,
        is_active: input.isActive,
        is_primary: false,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ branch }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create branch";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
