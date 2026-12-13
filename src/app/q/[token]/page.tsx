import { createHash } from "crypto";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { AlertTriangle, Loader2, QrCode } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { PublicQrMenu } from "@/components/qr/public-qr-menu";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MenuCategory, MenuItemWithRelations } from "@/types/catalog";

interface ResolvedQrMenuPayload {
  valid: boolean;
  reason?: "invalid" | "disabled" | "revoked" | "unavailable";
  restaurant_name?: string;
  restaurant_type?: string;
  logo_url?: string | null;
  currency?: string;
  branch_name?: string;
  table_number?: string;
  table_name?: string | null;
  categories?: MenuCategory[];
  items?: MenuItemWithRelations[];
}

function QrErrorView({ reason }: { reason?: string }) {
  const title =
    reason === "revoked"
      ? "QR Code Replaced or Revoked"
      : reason === "disabled"
        ? "Table QR Temporarily Disabled"
        : reason === "unavailable"
          ? "Restaurant Currently Unavailable"
          : "Invalid QR Code";

  const description =
    reason === "revoked"
      ? "This table QR code has been revoked and replaced with a newer code. Please scan the updated QR card on your table."
      : reason === "disabled"
        ? "This table QR code is currently disabled. Please ask a staff member for assistance."
        : reason === "unavailable"
          ? "This restaurant or branch is currently unavailable."
          : "We could not find an active menu for this QR code. Please check the link or ask restaurant staff.";

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            {reason === "invalid" ? (
              <QrCode className="size-6" />
            ) : (
              <AlertTriangle className="size-6" />
            )}
          </div>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {description}
        </CardContent>
      </Card>
    </div>
  );
}

async function PublicQrContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return <QrErrorView reason="unavailable" />;
  }

  const { token } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("resolve_qr_menu", {
    p_token: token,
  });

  if (error || !data) {
    return <QrErrorView reason="invalid" />;
  }

  const resolved = data as ResolvedQrMenuPayload;
  if (!resolved.valid) {
    return <QrErrorView reason={resolved.reason} />;
  }

  // Record anonymized scan event without storing raw IP addresses or PII
  const cookieStore = await cookies();
  const headerStore = await headers();
  const existingSid = cookieStore.get("sr_scan_sid")?.value;
  const ua = headerStore.get("user-agent") ?? "unknown";
  const dayKey = new Date().toISOString().slice(0, 10);
  const rawIdentity = existingSid || `${ua}:${dayKey}`;
  const sessionHash = createHash("sha256").update(rawIdentity).digest("hex");

  await supabase.rpc("record_qr_scan", {
    p_token: token,
    p_session_hash: sessionHash,
  });

  return (
    <PublicQrMenu
      restaurantName={resolved.restaurant_name ?? "Restaurant"}
      restaurantType={resolved.restaurant_type ?? "Restaurant"}
      logoUrl={resolved.logo_url ?? null}
      currency={resolved.currency ?? "INR"}
      branchName={resolved.branch_name ?? ""}
      tableNumber={resolved.table_number ?? ""}
      tableName={resolved.table_name ?? null}
      categories={resolved.categories ?? []}
      items={resolved.items ?? []}
    />
  );
}

export default function PublicQrPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <PublicQrContent params={params} />
    </Suspense>
  );
}
