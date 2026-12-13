import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { menuItemInputSchema } from "@/lib/validation/catalog-schema";

export async function GET(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:read");

    const branchId = new URL(request.url).searchParams.get("branchId");
    const supabase = await createClient();

    let itemsQuery = supabase
      .from("menu_items")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (branchId && branchId !== "all") {
      itemsQuery = itemsQuery.or(`branch_id.is.null,branch_id.eq.${branchId}`);
    }

    const [{ data: items, error: itemsError }, { data: variants }, { data: addons }] =
      await Promise.all([
        itemsQuery,
        supabase
          .from("menu_variants")
          .select("*")
          .eq("tenant_id", context.tenantId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("menu_addons")
          .select("*")
          .eq("tenant_id", context.tenantId),
      ]);

    if (itemsError) {
      return NextResponse.json({ error: itemsError.message }, { status: 500 });
    }

    const variantsByItem = new Map<string, unknown[]>();
    for (const v of variants ?? []) {
      const list = variantsByItem.get(v.menu_item_id) ?? [];
      list.push(v);
      variantsByItem.set(v.menu_item_id, list);
    }

    const addonsByItem = new Map<string, unknown[]>();
    for (const a of addons ?? []) {
      const list = addonsByItem.get(a.menu_item_id) ?? [];
      list.push(a);
      addonsByItem.set(a.menu_item_id, list);
    }

    const enriched = (items ?? []).map((item) => ({
      ...item,
      variants: variantsByItem.get(item.id) ?? [],
      addons: addonsByItem.get(item.id) ?? [],
    }));

    return NextResponse.json({ items: enriched });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load menu items";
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
    const parsed = menuItemInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid food item details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (
      (input.basePrice === null || input.basePrice === undefined) &&
      input.variants.length === 0
    ) {
      return NextResponse.json(
        { error: "Provide a base price or at least one variant price." },
        { status: 400 }
      );
    }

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

    const { data: item, error: itemError } = await supabase
      .from("menu_items")
      .insert({
        tenant_id: context.tenantId,
        branch_id: input.branchId ?? null,
        category_id: input.categoryId ?? null,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        base_price: input.basePrice ?? null,
        dietary_type: input.dietaryType,
        dietary_labels: input.dietaryLabels,
        prep_time_minutes: input.prepTimeMinutes ?? null,
        image_url: input.imageUrl || null,
        is_available: input.isAvailable,
        is_published: input.isPublished,
        sort_order: input.sortOrder,
      })
      .select("*")
      .single();

    if (itemError || !item) {
      return NextResponse.json(
        { error: itemError?.message ?? "Failed to create food item" },
        { status: 400 }
      );
    }

    let insertedVariants: unknown[] = [];
    if (input.variants.length > 0) {
      const { data: vData, error: vError } = await supabase
        .from("menu_variants")
        .insert(
          input.variants.map((v, idx) => ({
            tenant_id: context.tenantId,
            menu_item_id: item.id,
            name: v.name.trim(),
            price: v.price,
            is_default: v.isDefault ?? idx === 0,
            is_available: v.isAvailable,
            sort_order: v.sortOrder ?? idx,
          }))
        )
        .select("*");
      if (vError) {
        return NextResponse.json({ error: vError.message }, { status: 400 });
      }
      insertedVariants = vData ?? [];
    }

    let insertedAddons: unknown[] = [];
    if (input.addons.length > 0) {
      const { data: aData, error: aError } = await supabase
        .from("menu_addons")
        .insert(
          input.addons.map((a) => ({
            tenant_id: context.tenantId,
            menu_item_id: item.id,
            group_name: a.groupName.trim() || "Extras",
            name: a.name.trim(),
            price: a.price,
            is_required: a.isRequired,
            min_selection: a.minSelection,
            max_selection: a.maxSelection,
            is_available: a.isAvailable,
          }))
        )
        .select("*");
      if (aError) {
        return NextResponse.json({ error: aError.message }, { status: 400 });
      }
      insertedAddons = aData ?? [];
    }

    return NextResponse.json(
      {
        item: {
          ...item,
          variants: insertedVariants,
          addons: insertedAddons,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create food item";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
