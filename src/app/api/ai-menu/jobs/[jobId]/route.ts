import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { LOW_CONFIDENCE_THRESHOLD } from "@/constants";
import { computeExtractionSummary } from "@/lib/ai/extraction";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import {
  foodTypeSchema,
  updateImportItemSchema,
} from "@/lib/validation/menu-schema";

const addManualItemSchema = z.object({
  category_name: z.string().min(1),
  item_name: z.string().min(1),
  description: z.string().nullable().default(null),
  price: z.number().nonnegative().nullable(),
  dietary_type: foodTypeSchema.default("vegetarian"),
});

async function refreshJobSummary(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  jobId: string
) {
  const { data: allItems } = await supabase
    .from("menu_import_items")
    .select("category_name, price, variants, confidence_score, is_duplicate")
    .eq("tenant_id", tenantId)
    .eq("job_id", jobId);

  const items = allItems ?? [];
  const categories = new Set(
    items.map((i) => (i.category_name || "Uncategorized").trim().toLowerCase())
  );

  const summary = computeExtractionSummary(
    categories.size,
    items.map((i) => ({
      price: i.price as number | null,
      variantsCount: Array.isArray(i.variants) ? i.variants.length : 0,
      confidence: Number(i.confidence_score ?? 1),
      isDuplicate: Boolean(i.is_duplicate),
    }))
  );

  await supabase
    .from("menu_import_jobs")
    .update({ extraction_summary: summary })
    .eq("id", jobId)
    .eq("tenant_id", tenantId);

  return summary;
}

export async function GET(
  _request: NextRequest,
  contextParams: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:read");

    const supabase = await createClient();

    const [{ data: job }, { data: items }] = await Promise.all([
      supabase
        .from("menu_import_jobs")
        .select("*")
        .eq("id", jobId)
        .eq("tenant_id", context.tenantId)
        .maybeSingle(),
      supabase
        .from("menu_import_items")
        .select("*")
        .eq("job_id", jobId)
        .eq("tenant_id", context.tenantId)
        .order("source_page", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

    if (!job) {
      return NextResponse.json({ error: "Import job not found" }, { status: 404 });
    }

    return NextResponse.json({ job, items: items ?? [] });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch import job";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  contextParams: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    const body = await request.json();
    const parsed = updateImportItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid item update", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createClient();

    const { data: existing } = await supabase
      .from("menu_import_items")
      .select("*")
      .eq("id", input.id)
      .eq("job_id", jobId)
      .eq("tenant_id", context.tenantId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Draft item not found" }, { status: 404 });
    }

    const nextPrice = input.price !== undefined ? input.price : existing.price;
    const nextVariants =
      input.variants !== undefined ? input.variants : existing.variants;
    const confidence = Number(existing.confidence_score ?? 1);

    const warnings: string[] = [];
    if (
      nextPrice === null &&
      (!Array.isArray(nextVariants) || nextVariants.length === 0)
    ) {
      warnings.push("Missing price");
    }
    if (confidence < LOW_CONFIDENCE_THRESHOLD) {
      warnings.push(`Low confidence (${Math.round(confidence * 100)}%)`);
    }

    const updatePayload: Record<string, unknown> = {
      validation_warnings: warnings,
      review_status: input.review_status ?? "edited",
    };

    if (input.category_name !== undefined)
      updatePayload.category_name = input.category_name;
    if (input.category_description !== undefined)
      updatePayload.category_description = input.category_description;
    if (input.item_name !== undefined) updatePayload.item_name = input.item_name;
    if (input.description !== undefined)
      updatePayload.description = input.description;
    if (input.price !== undefined) updatePayload.price = input.price;
    if (input.dietary_type !== undefined)
      updatePayload.dietary_type = input.dietary_type;
    if (input.variants !== undefined) updatePayload.variants = input.variants;
    if (input.addons !== undefined) updatePayload.addons = input.addons;
    if (input.duplicate_resolution !== undefined)
      updatePayload.duplicate_resolution = input.duplicate_resolution;
    if (input.is_selected !== undefined)
      updatePayload.is_selected = input.is_selected;

    const { data: updatedItem, error } = await supabase
      .from("menu_import_items")
      .update(updatePayload)
      .eq("id", input.id)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const summary = await refreshJobSummary(supabase, context.tenantId, jobId);

    return NextResponse.json({ item: updatedItem, summary });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update draft item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  contextParams: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    const body = await request.json();
    const parsed = addManualItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid manual item", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const supabase = await createClient();

    const warnings = input.price === null ? ["Missing price"] : [];

    const { data: item, error } = await supabase
      .from("menu_import_items")
      .insert({
        tenant_id: context.tenantId,
        job_id: jobId,
        category_name: input.category_name,
        item_name: input.item_name,
        description: input.description,
        price: input.price,
        dietary_type: input.dietary_type,
        confidence_score: 1,
        source_page: 1,
        validation_warnings: warnings,
        duplicate_resolution: "keep_separate",
        review_status: "edited",
        is_selected: true,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const summary = await refreshJobSummary(supabase, context.tenantId, jobId);

    return NextResponse.json({ item, summary }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add manual item";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  contextParams: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    const itemId = new URL(request.url).searchParams.get("itemId");
    const supabase = await createClient();

    if (itemId) {
      const { error } = await supabase
        .from("menu_import_items")
        .delete()
        .eq("id", itemId)
        .eq("job_id", jobId)
        .eq("tenant_id", context.tenantId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      const summary = await refreshJobSummary(supabase, context.tenantId, jobId);
      return NextResponse.json({ deletedItemId: itemId, summary });
    }

    const { error } = await supabase
      .from("menu_import_jobs")
      .delete()
      .eq("id", jobId)
      .eq("tenant_id", context.tenantId)
      .neq("status", "published");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ deletedJobId: jobId });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete item or job";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
