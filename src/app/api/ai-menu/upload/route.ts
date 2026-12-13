import { NextResponse, type NextRequest } from "next/server";
import { MAX_MENU_UPLOAD_SIZE_BYTES } from "@/constants";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import type { MenuImportSourceType } from "@/types/menu";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_FILES_PER_UPLOAD = 10;

export async function POST(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    const formData = await request.formData();
    const entries = formData.getAll("files");
    const files = entries.filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one PDF or image file." },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES_PER_UPLOAD) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_PER_UPLOAD} files allowed per import.` },
        { status: 400 }
      );
    }

    for (const file of files) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        return NextResponse.json(
          {
            error: `Unsupported file type "${file.type}" for "${file.name}". Allowed: PDF, JPG, JPEG, PNG, WebP.`,
          },
          { status: 400 }
        );
      }

      if (file.size > MAX_MENU_UPLOAD_SIZE_BYTES) {
        return NextResponse.json(
          {
            error: `File "${file.name}" exceeds the 20 MB size limit.`,
          },
          { status: 400 }
        );
      }
    }

    const hasPdf = files.some((f) => f.type === "application/pdf");
    if (hasPdf && files.length > 1) {
      return NextResponse.json(
        {
          error:
            "Please upload either a single multi-page PDF or multiple menu images, not both together.",
        },
        { status: 400 }
      );
    }

    const sourceType: MenuImportSourceType = hasPdf
      ? "pdf"
      : files.length > 1
        ? "multi_image"
        : "image";

    const supabase = await createClient();

    const { data: job, error: jobError } = await supabase
      .from("menu_import_jobs")
      .insert({
        tenant_id: context.tenantId,
        branch_id: context.branchId,
        uploaded_by: context.userId,
        source_type: sourceType,
        status: "uploaded",
        file_urls: [],
      })
      .select("*")
      .single();

    if (jobError || !job) {
      return NextResponse.json(
        { error: jobError?.message ?? "Failed to create import job" },
        { status: 500 }
      );
    }

    const storagePaths: string[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${context.tenantId}/${job.id}/${i + 1}-${safeName}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const { error: uploadError } = await supabase.storage
        .from("menu-imports")
        .upload(storagePath, buffer, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        await supabase
          .from("menu_import_jobs")
          .update({
            status: "failed",
            error_message: uploadError.message,
          })
          .eq("id", job.id);

        return NextResponse.json(
          { error: `Storage upload failed: ${uploadError.message}` },
          { status: 500 }
        );
      }

      storagePaths.push(storagePath);
    }

    const { data: updatedJob, error: updateError } = await supabase
      .from("menu_import_jobs")
      .update({ file_urls: storagePaths })
      .eq("id", job.id)
      .select("*")
      .single();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ job: updatedJob }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to upload menu files";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
