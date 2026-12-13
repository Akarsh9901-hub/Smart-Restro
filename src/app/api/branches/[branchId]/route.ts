import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { assertPermission } from "@/lib/tenant/permissions";
import { updateBranchSchema } from "@/lib/validation/branch-schema";

export async function PATCH(
  request: NextRequest,
  contextParams: { params: Promise<{ branchId: string }> }
) {
  try {
    const { branchId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "branch:manage");

    if (
      context.role === "manager" &&
      context.branchId &&
      context.branchId !== branchId
    ) {
      return NextResponse.json(
        { error: "Forbidden: managers can only update their assigned branch" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateBranchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid branch update payload",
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

    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name;
    if (input.code !== undefined) updatePayload.code = input.code.toUpperCase();
    if (input.address !== undefined) updatePayload.address = input.address;
    if (input.city !== undefined) updatePayload.city = input.city;
    if (input.state !== undefined) updatePayload.state = input.state;
    if (input.postalCode !== undefined)
      updatePayload.postal_code = input.postalCode;
    if (input.country !== undefined) updatePayload.country = input.country;
    if (input.phone !== undefined) updatePayload.phone = input.phone;
    if (input.email !== undefined) updatePayload.email = input.email || null;
    if (input.managerUserId !== undefined)
      updatePayload.manager_user_id = input.managerUserId;
    if (input.isActive !== undefined) updatePayload.is_active = input.isActive;

    const { data: branch, error } = await supabase
      .from("branches")
      .update(updatePayload)
      .eq("id", branchId)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!branch) {
      return NextResponse.json(
        { error: "Branch not found in your restaurant" },
        { status: 404 }
      );
    }

    return NextResponse.json({ branch });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update branch";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
