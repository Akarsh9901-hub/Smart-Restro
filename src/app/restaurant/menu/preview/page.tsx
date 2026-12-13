import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { CustomerMenuPreview } from "@/components/menu/customer-menu-preview";
import type {
  MenuAddon,
  MenuCategory,
  MenuItemWithRelations,
  MenuVariant,
} from "@/types/catalog";

async function PreviewContent({
  searchParams,
}: {
  searchParams: Promise<{ branchId?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const { branchId } = await searchParams;
  const context = await resolveTenantContext();
  const supabase = await createClient();

  let itemsQuery = supabase
    .from("menu_items")
    .select("*")
    .eq("tenant_id", context.tenantId)
    .eq("is_published", true)
    .order("sort_order", { ascending: true });

  if (branchId && branchId !== "all") {
    itemsQuery = itemsQuery.or(`branch_id.is.null,branch_id.eq.${branchId}`);
  }

  const [
    { data: tenant },
    { data: categories },
    { data: items },
    { data: variants },
    { data: addons },
  ] = await Promise.all([
    supabase
      .from("tenants")
      .select("name, restaurant_type, logo_url, currency")
      .eq("id", context.tenantId)
      .single(),
    supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("sort_order", { ascending: true }),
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

  const variantsByItem = new Map<string, MenuVariant[]>();
  for (const v of (variants as MenuVariant[] | null) ?? []) {
    const list = variantsByItem.get(v.menu_item_id) ?? [];
    list.push(v);
    variantsByItem.set(v.menu_item_id, list);
  }

  const addonsByItem = new Map<string, MenuAddon[]>();
  for (const a of (addons as MenuAddon[] | null) ?? []) {
    const list = addonsByItem.get(a.menu_item_id) ?? [];
    list.push(a);
    addonsByItem.set(a.menu_item_id, list);
  }

  const enrichedItems: MenuItemWithRelations[] = (items ?? []).map((item) => ({
    ...item,
    dietary_labels: Array.isArray(item.dietary_labels)
      ? (item.dietary_labels as string[])
      : [],
    variants: variantsByItem.get(item.id) ?? [],
    addons: addonsByItem.get(item.id) ?? [],
  }));

  return (
    <CustomerMenuPreview
      restaurantName={tenant?.name ?? "Restaurant"}
      restaurantType={tenant?.restaurant_type ?? "Restaurant"}
      logoUrl={tenant?.logo_url ?? null}
      currency={tenant?.currency ?? "INR"}
      categories={(categories as MenuCategory[] | null) ?? []}
      items={enrichedItems}
    />
  );
}

export default function CustomerMenuPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ branchId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <PreviewContent searchParams={searchParams} />
    </Suspense>
  );
}
