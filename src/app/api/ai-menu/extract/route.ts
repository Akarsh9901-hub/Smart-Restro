import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isGeminiConfigured } from "@/config/env";
import {
  buildItemValidationWarnings,
  computeExtractionSummary,
  extractMenuFromImages,
  extractMenuFromPdf,
  findExistingCatalogMatch,
} from "@/lib/ai/extraction";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";

const extractRequestSchema = z.object({
  jobId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    const body = await request.json();
    const parsed = extractRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid jobId is required" },
        { status: 400 }
      );
    }

    const { jobId } = parsed.data;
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

    if (!isGeminiConfigured()) {
      const msg =
        "Gemini API is not configured. Set GEMINI_API_KEY and GEMINI_MODEL in .env.local to run AI menu extraction.";
      await supabase
        .from("menu_import_jobs")
        .update({ status: "failed", error_message: msg })
        .eq("id", jobId);

      return NextResponse.json({ error: msg }, { status: 503 });
    }

    await supabase
      .from("menu_import_jobs")
      .update({ status: "processing", error_message: null })
      .eq("id", jobId);

    const filePaths = (job.file_urls as string[] | null) ?? [];
    if (filePaths.length === 0) {
      return NextResponse.json(
        { error: "No uploaded files found for this import job" },
        { status: 400 }
      );
    }

    const buffers: Buffer[] = [];
    for (const path of filePaths) {
      const { data: blob, error: downloadError } = await supabase.storage
        .from("menu-imports")
        .download(path);

      if (downloadError || !blob) {
        throw new Error(
          `Failed to download uploaded file "${path}": ${downloadError?.message ?? "unknown error"}`
        );
      }

      buffers.push(Buffer.from(await blob.arrayBuffer()));
    }

    const extraction =
      job.source_type === "pdf"
        ? await extractMenuFromPdf(buffers[0])
        : await extractMenuFromImages(buffers);

    // Fetch existing catalog items for duplicate detection
    const { data: existingItems } = await supabase
      .from("menu_items")
      .select("id, name")
      .eq("tenant_id", context.tenantId);

    const existingCatalog = existingItems ?? [];
    const seenInBatch = new Set<string>();

    const rowsToInsert: Array<Record<string, unknown>> = [];
    const summaryInput: Array<{
      price: number | null;
      variantsCount: number;
      confidence: number;
      isDuplicate: boolean;
    }> = [];

    for (const category of extraction.categories) {
      for (const item of category.items) {
        const catalogMatch = findExistingCatalogMatch(item.name, existingCatalog);
        const batchKey = item.name.trim().toLowerCase();
        const isBatchDuplicate = seenInBatch.has(batchKey);
        seenInBatch.add(batchKey);

        const isDuplicate = Boolean(catalogMatch) || isBatchDuplicate;
        const warnings = buildItemValidationWarnings(item);
        if (catalogMatch) {
          warnings.push(`Matches existing item "${catalogMatch.name}"`);
        } else if (isBatchDuplicate) {
          warnings.push("Duplicate within uploaded menu");
        }

        summaryInput.push({
          price: item.price,
          variantsCount: item.variants.length,
          confidence: item.confidence,
          isDuplicate,
        });

        rowsToInsert.push({
          tenant_id: context.tenantId,
          job_id: job.id,
          category_name: category.name,
          category_description: category.description,
          item_name: item.name,
          description: item.description,
          price: item.price,
          dietary_type: item.food_type,
          dietary_labels: item.dietary_labels,
          original_language: item.original_language,
          source_page: item.source_page,
          variants: item.variants,
          addons: item.add_ons,
          confidence_score: item.confidence,
          validation_warnings: warnings,
          is_duplicate: isDuplicate,
          duplicate_of_item_id: catalogMatch?.id ?? null,
          duplicate_resolution: isDuplicate ? "pending" : "keep_separate",
          review_status: "pending",
          is_selected: true,
          raw_payload: item,
        });
      }
    }

    // Clear any prior draft items if re-extracting
    await supabase.from("menu_import_items").delete().eq("job_id", job.id);

    let insertedItems: unknown[] = [];
    if (rowsToInsert.length > 0) {
      const { data: inserted, error: insertError } = await supabase
        .from("menu_import_items")
        .insert(rowsToInsert)
        .select("*");

      if (insertError) {
        throw new Error(insertError.message);
      }
      insertedItems = inserted ?? [];
    }

    const summary = computeExtractionSummary(
      extraction.categories.length,
      summaryInput
    );

    const { data: updatedJob, error: updateJobError } = await supabase
      .from("menu_import_jobs")
      .update({
        status: "review_pending",
        detected_languages: extraction.detected_languages,
        extraction_summary: summary,
      })
      .eq("id", job.id)
      .select("*")
      .single();

    if (updateJobError) {
      throw new Error(updateJobError.message);
    }

    return NextResponse.json({
      job: updatedJob,
      items: insertedItems,
      summary,
      warnings: extraction.warnings,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof (error as { message: unknown }).message === "string"
          ? (error as { message: string }).message
          : "AI menu extraction failed";

    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
