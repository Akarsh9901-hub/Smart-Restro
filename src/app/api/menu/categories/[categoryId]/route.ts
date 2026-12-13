import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { categoryUpdateSchema } from "@/lib/validation/catalog-schema";

export async function PATCH(
  request: NextRequest,
  contextParams: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { categoryId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const body = await request.json();
    const parsed = categoryUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid category update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name.trim();
    if (input.description !== undefined)
      updatePayload.description = input.description?.trim() || null;
    if (input.imageUrl !== undefined)
      updatePayload.image_url = input.imageUrl || null;
    if (input.branchId !== undefined) updatePayload.branch_id = input.branchId;
    if (input.sortOrder !== undefined) updatePayload.sort_order = input.sortOrder;
    if (input.isActive !== undefined) updatePayload.is_active = input.isActive;

    const supabase = await createClient();
    const { data: category, error } = await supabase
      .from("categories")
      .update(updatePayload)
      .eq("id", categoryId)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ error: "Category not found" }, { status: 404 });
    }

    return NextResponse.json({ category });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update category";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  request: NextRequest,
  contextParams: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { categoryId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const { searchParams } = new URL(request.url);
    const reassignToCategoryId = searchParams.get("reassignToCategoryId");
    const unassignItems = searchParams.get("unassignItems") === "true";

    const supabase = await createClient();

    const { count: itemCount, error: countError } = await supabase
      .from("menu_items")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenantId)
      .eq("category_id", categoryId);

    if (countError) {
      return NextResponse.json({ error: countError.message }, { status: 500 });
    }

    if ((itemCount ?? 0) > 0) {
      if (reassignToCategoryId) {
        const { data: targetCat } = await supabase
          .from("categories")
          .select("id")
          .eq("id", reassignToCategoryId)
          .eq("tenant_id", context.tenantId)
          .maybeSingle();

        if (!targetCat) {
          return NextResponse.json(
            { error: "Target category for reassignment was not found." },
            { status: 400 }
          );
        }

        await supabase
          .from("menu_items")
          .update({ category_id: reassignToCategoryId })
          .eq("tenant_id", context.tenantId)
          .eq("category_id", categoryId);
      } else if (unassignItems) {
        await supabase
          .from("menu_items")
          .update({ category_id: null })
          .eq("tenant_id", context.tenantId)
          .eq("category_id", categoryId);
      } else {
        return NextResponse.json(
          {
            error: `Category contains ${itemCount} food item(s). Reassign or unassign them before deleting.`,
            itemCount,
            requiresReassignment: true,
          },
          { status: 409 }
        );
      }
    }

    const { error: deleteError } = await supabase
      .from("categories")
      .delete()
      .eq("id", categoryId)
      .eq("tenant_id", context.tenantId);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 400 });
    }

    return NextResponse.json({ deletedCategoryId: categoryId });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete category";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
