import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { hasPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { MenuManagementClient } from "@/components/menu/menu-management-client";
import type {
  MenuAddon,
  MenuCategory,
  MenuItemWithRelations,
  MenuVariant,
} from "@/types/catalog";
import type { BranchRecord } from "@/types/database";

async function MenuManagementContent() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const context = await resolveTenantContext();
  const supabase = await createClient();

  const [
    { data: tenant },
    { data: branches },
    { data: categories },
    { data: items },
    { data: variants },
    { data: addons },
  ] = await Promise.all([
    supabase
      .from("tenants")
      .select("currency")
      .eq("id", context.tenantId)
      .single(),
    supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .eq("is_active", true)
      .order("is_primary", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("menu_items")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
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
    <MenuManagementClient
      initialCategories={(categories as MenuCategory[] | null) ?? []}
      initialItems={enrichedItems}
      branches={(branches as BranchRecord[] | null) ?? []}
      currency={tenant?.currency ?? "INR"}
      canWrite={hasPermission(context.role, "menu:write")}
    />
  );
}

export default function MenuManagementPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <MenuManagementContent />
    </Suspense>
  );
}
