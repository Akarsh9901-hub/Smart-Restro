import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";

export async function POST(
  _request: NextRequest,
  contextParams: { params: Promise<{ itemId: string }> }
) {
  try {
    const { itemId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const supabase = await createClient();

    const [{ data: source }, { data: variants }, { data: addons }] =
      await Promise.all([
        supabase
          .from("menu_items")
          .select("*")
          .eq("id", itemId)
          .eq("tenant_id", context.tenantId)
          .maybeSingle(),
        supabase
          .from("menu_variants")
          .select("*")
          .eq("menu_item_id", itemId)
          .eq("tenant_id", context.tenantId),
        supabase
          .from("menu_addons")
          .select("*")
          .eq("menu_item_id", itemId)
          .eq("tenant_id", context.tenantId),
      ]);

    if (!source) {
      return NextResponse.json({ error: "Food item not found" }, { status: 404 });
    }

    const { data: duplicated, error: insertError } = await supabase
      .from("menu_items")
      .insert({
        tenant_id: context.tenantId,
        branch_id: source.branch_id,
        category_id: source.category_id,
        name: `${source.name} (Copy)`,
        description: source.description,
        base_price: source.base_price,
        dietary_type: source.dietary_type,
        dietary_labels: source.dietary_labels ?? [],
        prep_time_minutes: source.prep_time_minutes,
        image_url: source.image_url,
        is_available: source.is_available,
        is_published: source.is_published,
        sort_order: source.sort_order + 1,
      })
      .select("*")
      .single();

    if (insertError || !duplicated) {
      return NextResponse.json(
        { error: insertError?.message ?? "Failed to duplicate item" },
        { status: 400 }
      );
    }

    let insertedVariants: unknown[] = [];
    if (variants && variants.length > 0) {
      const { data: vData } = await supabase
        .from("menu_variants")
        .insert(
          variants.map((v) => ({
            tenant_id: context.tenantId,
            menu_item_id: duplicated.id,
            name: v.name,
            price: v.price,
            is_default: v.is_default,
            is_available: v.is_available,
            sort_order: v.sort_order,
          }))
        )
        .select("*");
      insertedVariants = vData ?? [];
    }

    let insertedAddons: unknown[] = [];
    if (addons && addons.length > 0) {
      const { data: aData } = await supabase
        .from("menu_addons")
        .insert(
          addons.map((a) => ({
            tenant_id: context.tenantId,
            menu_item_id: duplicated.id,
            group_name: a.group_name,
            name: a.name,
            price: a.price,
            is_required: a.is_required,
            min_selection: a.min_selection,
            max_selection: a.max_selection,
            is_available: a.is_available,
          }))
        )
        .select("*");
      insertedAddons = aData ?? [];
    }

    return NextResponse.json(
      {
        item: {
          ...duplicated,
          variants: insertedVariants,
          addons: insertedAddons,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to duplicate item";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
