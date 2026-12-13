import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import {
  mapFoodTypeToDbDietaryType,
  publishMenuImportSchema,
} from "@/lib/validation/menu-schema";
import type { ExtractedMenuAddon, ExtractedMenuVariant } from "@/types/menu";

export async function POST(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    // Only restaurant owners (or super_admin) can publish extracted menus
    assertPermission(context.role, "menu:publish");

    const body = await request.json();
    const parsed = publishMenuImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Owner approval and at least one selected item are required.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { jobId, selectedItemIds } = parsed.data;
    const supabase = await createClient();

    const { data: job, error: jobError } = await supabase
      .from("menu_import_jobs")
      .select("*")
      .eq("id", jobId)
      .eq("tenant_id", context.tenantId)
      .maybeSingle();

    if (jobError || !job) {
      return NextResponse.json(
        { error: "Menu import job not found" },
        { status: 404 }
      );
    }

    if (job.status === "published") {
      return NextResponse.json(
        { error: "This menu import job has already been published." },
        { status: 400 }
      );
    }

    const { data: selectedItems, error: itemsError } = await supabase
      .from("menu_import_items")
      .select("*")
      .eq("job_id", jobId)
      .eq("tenant_id", context.tenantId)
      .in("id", selectedItemIds);

    if (itemsError || !selectedItems || selectedItems.length === 0) {
      return NextResponse.json(
        { error: "No valid draft items selected for publishing." },
        { status: 400 }
      );
    }

    // Check for unresolved duplicates among selected items
    const unresolvedDuplicate = selectedItems.find(
      (item) => item.is_duplicate && item.duplicate_resolution === "pending"
    );
    if (unresolvedDuplicate) {
      return NextResponse.json(
        {
          error: `Please choose how to handle duplicate item "${unresolvedDuplicate.item_name}" (Merge, Keep Separate, or Skip) before publishing.`,
        },
        { status: 400 }
      );
    }

    // Load existing categories for this tenant
    const { data: existingCategories } = await supabase
      .from("categories")
      .select("id, name")
      .eq("tenant_id", context.tenantId);

    const categoryMap = new Map<string, string>(
      (existingCategories ?? []).map((c) => [c.name.trim().toLowerCase(), c.id])
    );

    let publishedCount = 0;
    let mergedCount = 0;

    for (const draft of selectedItems) {
      if (draft.duplicate_resolution === "skip") {
        continue;
      }

      const categoryName = (draft.category_name || "Uncategorized").trim();
      const catKey = categoryName.toLowerCase();
      let categoryId = categoryMap.get(catKey) ?? null;

      if (!categoryId) {
        const { data: newCat, error: catError } = await supabase
          .from("categories")
          .insert({
            tenant_id: context.tenantId,
            branch_id: job.branch_id,
            name: categoryName,
            description: draft.category_description,
            is_active: true,
          })
          .select("id")
          .single();

        if (catError || !newCat) {
          throw new Error(catError?.message ?? "Failed to create category");
        }
        const createdCategoryId: string = newCat.id;
        categoryId = createdCategoryId;
        categoryMap.set(catKey, createdCategoryId);
      }

      const dietaryType = mapFoodTypeToDbDietaryType(draft.dietary_type);
      const variants = (draft.variants as ExtractedMenuVariant[] | null) ?? [];
      const addons = (draft.addons as ExtractedMenuAddon[] | null) ?? [];

      let targetMenuItemId: string;

      if (
        draft.is_duplicate &&
        draft.duplicate_of_item_id &&
        draft.duplicate_resolution === "merge"
      ) {
        const { data: updated, error: updateError } = await supabase
          .from("menu_items")
          .update({
            category_id: categoryId,
            description: draft.description,
            base_price: draft.price,
            dietary_type: dietaryType,
            is_published: true,
            is_available: true,
          })
          .eq("id", draft.duplicate_of_item_id)
          .eq("tenant_id", context.tenantId)
          .select("id")
          .single();

        if (updateError || !updated) {
          throw new Error(
            updateError?.message ?? "Failed to merge duplicate menu item"
          );
        }
        targetMenuItemId = updated.id;
        mergedCount += 1;
      } else {
        const { data: inserted, error: insertError } = await supabase
          .from("menu_items")
          .insert({
            tenant_id: context.tenantId,
            branch_id: job.branch_id,
            category_id: categoryId,
            name: draft.item_name,
            description: draft.description,
            base_price: draft.price,
            dietary_type: dietaryType,
            is_available: true,
            is_published: true,
          })
          .select("id")
          .single();

        if (insertError || !inserted) {
          throw new Error(
            insertError?.message ?? "Failed to publish menu item"
          );
        }
        targetMenuItemId = inserted.id;
        publishedCount += 1;
      }

      // Insert variants with valid numeric prices
      const validVariants = variants.filter(
        (v) => v.name && typeof v.price === "number" && v.price >= 0
      );
      if (validVariants.length > 0) {
        await supabase.from("menu_variants").insert(
          validVariants.map((v, idx) => ({
            tenant_id: context.tenantId,
            menu_item_id: targetMenuItemId,
            name: v.name,
            price: v.price as number,
            is_default: idx === 0,
            is_available: true,
          }))
        );
      }

      // Insert add-ons with valid numeric prices
      const validAddons = addons.filter(
        (a) => a.name && typeof a.price === "number" && a.price >= 0
      );
      if (validAddons.length > 0) {
        await supabase.from("menu_addons").insert(
          validAddons.map((a) => ({
            tenant_id: context.tenantId,
            menu_item_id: targetMenuItemId,
            name: a.name,
            price: a.price as number,
            is_available: true,
          }))
        );
      }
    }

    await supabase
      .from("menu_import_items")
      .update({ review_status: "approved" })
      .in("id", selectedItemIds)
      .eq("tenant_id", context.tenantId);

    const now = new Date().toISOString();
    const { data: publishedJob } = await supabase
      .from("menu_import_jobs")
      .update({
        status: "published",
        approved_by: context.userId,
        approved_at: now,
        published_at: now,
      })
      .eq("id", jobId)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .single();

    return NextResponse.json({
      job: publishedJob,
      publishedCount,
      mergedCount,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to publish menu items";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
