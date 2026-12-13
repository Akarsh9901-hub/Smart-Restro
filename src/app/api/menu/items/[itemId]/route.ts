import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { menuItemUpdateSchema } from "@/lib/validation/catalog-schema";

export async function PATCH(
  request: NextRequest,
  contextParams: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const body = await request.json();
    const parsed = menuItemUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid food item update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const updatePayload: Record<string, unknown> = {};
    if (input.name !== undefined) updatePayload.name = input.name.trim();
    if (input.description !== undefined)
      updatePayload.description = input.description?.trim() || null;
    if (input.categoryId !== undefined)
      updatePayload.category_id = input.categoryId;
    if (input.branchId !== undefined) updatePayload.branch_id = input.branchId;
    if (input.basePrice !== undefined)
      updatePayload.base_price = input.basePrice;
    if (input.dietaryType !== undefined)
      updatePayload.dietary_type = input.dietaryType;
    if (input.dietaryLabels !== undefined)
      updatePayload.dietary_labels = input.dietaryLabels;
    if (input.prepTimeMinutes !== undefined)
      updatePayload.prep_time_minutes = input.prepTimeMinutes;
    if (input.imageUrl !== undefined)
      updatePayload.image_url = input.imageUrl || null;
    if (input.isAvailable !== undefined)
      updatePayload.is_available = input.isAvailable;
    if (input.isPublished !== undefined)
      updatePayload.is_published = input.isPublished;
    if (input.sortOrder !== undefined) updatePayload.sort_order = input.sortOrder;

    const supabase = await createClient();

    const { data: item, error: itemError } = await supabase
      .from("menu_items")
      .update(updatePayload)
      .eq("id", itemId)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .maybeSingle();

    if (itemError) {
      return NextResponse.json({ error: itemError.message }, { status: 400 });
    }
    if (!item) {
      return NextResponse.json({ error: "Food item not found" }, { status: 404 });
    }

    if (input.variants !== undefined) {
      await supabase
        .from("menu_variants")
        .delete()
        .eq("menu_item_id", itemId)
        .eq("tenant_id", context.tenantId);

      if (input.variants.length > 0) {
        const { error: vErr } = await supabase.from("menu_variants").insert(
          input.variants.map((v, idx) => ({
            tenant_id: context.tenantId,
            menu_item_id: itemId,
            name: v.name.trim(),
            price: v.price,
            is_default: v.isDefault ?? idx === 0,
            is_available: v.isAvailable,
            sort_order: v.sortOrder ?? idx,
          }))
        );
        if (vErr) {
          return NextResponse.json({ error: vErr.message }, { status: 400 });
        }
      }
    }

    if (input.addons !== undefined) {
      await supabase
        .from("menu_addons")
        .delete()
        .eq("menu_item_id", itemId)
        .eq("tenant_id", context.tenantId);

      if (input.addons.length > 0) {
        const { error: aErr } = await supabase.from("menu_addons").insert(
          input.addons.map((a) => ({
            tenant_id: context.tenantId,
            menu_item_id: itemId,
            group_name: a.groupName.trim() || "Extras",
            name: a.name.trim(),
            price: a.price,
            is_required: a.isRequired,
            min_selection: a.minSelection,
            max_selection: a.maxSelection,
            is_available: a.isAvailable,
          }))
        );
        if (aErr) {
          return NextResponse.json({ error: aErr.message }, { status: 400 });
        }
      }
    }

    const [{ data: variants }, { data: addons }] = await Promise.all([
      supabase
        .from("menu_variants")
        .select("*")
        .eq("menu_item_id", itemId)
        .eq("tenant_id", context.tenantId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("menu_addons")
        .select("*")
        .eq("menu_item_id", itemId)
        .eq("tenant_id", context.tenantId),
    ]);

    return NextResponse.json({
      item: {
        ...item,
        variants: variants ?? [],
        addons: addons ?? [],
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update food item";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(
  _request: NextRequest,
  contextParams: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const supabase = await createClient();
    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", itemId)
      .eq("tenant_id", context.tenantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ deletedItemId: itemId });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete food item";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
