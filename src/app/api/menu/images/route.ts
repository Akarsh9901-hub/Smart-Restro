import { NextResponse, type NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { preprocessMenuImage } from "@/lib/image/processor";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "items").replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Image file is required." },
        { status: 400 }
      );
    }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported image type. Allowed: JPG, JPEG, PNG, WebP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds the 10 MB limit." },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const compressed = await preprocessMenuImage(rawBuffer, {
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 82,
      outputFormat: "webp",
    });

    const storagePath = `${context.tenantId}/${folder || "items"}/${uuidv4()}.webp`;
    const supabase = await createClient();

    const { error: uploadError } = await supabase.storage
      .from("menu-images")
      .upload(storagePath, compressed.buffer, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Image upload failed: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("menu-images").getPublicUrl(storagePath);

    return NextResponse.json({
      publicUrl,
      storagePath,
      width: compressed.width,
      height: compressed.height,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to upload image";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:write");

    const { searchParams } = new URL(request.url);
    const storagePath = searchParams.get("path");

    if (!storagePath || !storagePath.startsWith(`${context.tenantId}/`)) {
      return NextResponse.json(
        { error: "Invalid image path for this restaurant." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { error } = await supabase.storage
      .from("menu-images")
      .remove([storagePath]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete image";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
