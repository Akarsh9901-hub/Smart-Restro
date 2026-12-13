import { NextResponse, type NextRequest } from "next/server";
import { generateSecureQrToken } from "@/lib/qr/token";
import { createClient } from "@/lib/supabase/server";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { qrActionSchema } from "@/lib/validation/qr-schema";

export async function POST(
  request: NextRequest,
  contextParams: { params: Promise<{ qrId: string }> }
) {
  try {
    const { qrId } = await contextParams.params;
    const context = await resolveTenantContext();
    assertPermission(context.role, "branch:manage");

    const body = await request.json();
    const parsed = qrActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid QR action", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const supabase = await createClient();
    const origin = new URL(request.url).origin;

    const { data: existingQr } = await supabase
      .from("qr_codes")
      .select("*")
      .eq("id", qrId)
      .eq("tenant_id", context.tenantId)
      .maybeSingle();

    if (!existingQr) {
      return NextResponse.json({ error: "QR code not found" }, { status: 404 });
    }

    if (action === "regenerate") {
      // Invalidate old token permanently
      await supabase
        .from("qr_codes")
        .update({
          status: "revoked",
          is_active: false,
          revoked_at: new Date().toISOString(),
        })
        .eq("id", existingQr.id)
        .eq("tenant_id", context.tenantId);

      const newToken = generateSecureQrToken();
      const { data: newQr, error: insertErr } = await supabase
        .from("qr_codes")
        .insert({
          tenant_id: context.tenantId,
          branch_id: existingQr.branch_id,
          table_id: existingQr.table_id,
          code_token: newToken,
          target_url: `${origin}/q/${newToken}`,
          status: "active",
          is_active: true,
        })
        .select("*")
        .single();

      if (insertErr || !newQr) {
        return NextResponse.json(
          { error: insertErr?.message ?? "Failed to regenerate QR" },
          { status: 500 }
        );
      }

      return NextResponse.json({ qrCode: newQr, regenerated: true });
    }

    if (existingQr.status === "revoked") {
      return NextResponse.json(
        { error: "Revoked QR codes cannot be reactivated. Regenerate a new QR code instead." },
        { status: 400 }
      );
    }

    const updatePayload =
      action === "activate"
        ? { status: "active", is_active: true }
        : action === "disable"
          ? { status: "disabled", is_active: false }
          : {
              status: "revoked",
              is_active: false,
              revoked_at: new Date().toISOString(),
            };

    const { data: updatedQr, error: updateErr } = await supabase
      .from("qr_codes")
      .update(updatePayload)
      .eq("id", existingQr.id)
      .eq("tenant_id", context.tenantId)
      .select("*")
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    return NextResponse.json({ qrCode: updatedQr });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update QR code";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
