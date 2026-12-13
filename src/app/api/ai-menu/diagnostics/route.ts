import { NextResponse } from "next/server";
import { getGeminiDiagnostics } from "@/lib/ai/gemini";
import { assertPermission } from "@/lib/tenant/permissions";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";

export async function GET() {
  try {
    const context = await resolveTenantContext();
    assertPermission(context.role, "menu:import_ai");

    return NextResponse.json(getGeminiDiagnostics());
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Diagnostics check failed";
    const status = message.startsWith("Unauthorized")
      ? 401
      : message.startsWith("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
