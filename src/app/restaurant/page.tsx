import { Suspense } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  GitBranch,
  Loader2,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { resolveTenantContext } from "@/lib/tenant/resolve-tenant";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BranchRecord, TenantRecord } from "@/types/database";

async function OverviewContent() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const context = await resolveTenantContext();
  const supabase = await createClient();

  const [{ data: tenant }, { data: branches }] = await Promise.all([
    supabase
      .from("tenants")
      .select("*")
      .eq("id", context.tenantId)
      .single(),
    supabase
      .from("branches")
      .select("*")
      .eq("tenant_id", context.tenantId)
      .order("is_primary", { ascending: false }),
  ]);

  const typedTenant = tenant as TenantRecord;
  const typedBranches = (branches as BranchRecord[] | null) ?? [];
  const activeBranches = typedBranches.filter((b) => b.is_active);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {typedTenant.name} Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Multi-tenant restaurant workspace · Tenant ID:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {typedTenant.id.slice(0, 8)}...
            </code>
          </p>
        </div>
        <Link href="/restaurant/branches">
          <Button>
            <GitBranch className="mr-2 size-4" />
            Manage Branches
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Setup Status</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckCircle2 className="size-5 text-emerald-600" />
              {typedTenant.onboarding_completed ? "Completed" : "In Progress"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Onboarding step {typedTenant.onboarding_step} of 5
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Branches</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="size-5 text-primary" />
              {activeBranches.length} / {typedBranches.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Operational locations
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Restaurant Type</CardDescription>
            <CardTitle className="text-lg">
              {typedTenant.restaurant_type}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {typedTenant.currency} · {typedTenant.timezone}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Your Access Role</CardDescription>
            <CardTitle className="flex items-center gap-2 text-lg uppercase">
              <ShieldCheck className="size-5 text-primary" />
              {context.role.replace("_", " ")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Protected by server &amp; RLS
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Restaurant Profile</CardTitle>
            <CardDescription>
              Registered business details for {typedTenant.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-start gap-2.5 text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" />
              <span>
                {[
                  typedTenant.address,
                  typedTenant.city,
                  typedTenant.state,
                  typedTenant.postal_code,
                  typedTenant.country,
                ]
                  .filter(Boolean)
                  .join(", ") || "Address not set"}
              </span>
            </div>
            <div className="flex flex-wrap gap-4 pt-1 text-xs text-muted-foreground">
              <span>Contact: {typedTenant.contact_number || "N/A"}</span>
              <span>Slug: {typedTenant.slug}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Branches</CardTitle>
              <CardDescription>
                Locations configured under your restaurant
              </CardDescription>
            </div>
            <Link
              href="/restaurant/branches"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {typedBranches.map((branch) => (
              <div
                key={branch.id}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">
                    {branch.name}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({branch.code})
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[branch.city, branch.state].filter(Boolean).join(", ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {branch.is_primary && (
                    <Badge variant="outline">Primary</Badge>
                  )}
                  <Badge variant={branch.is_active ? "secondary" : "destructive"}>
                    {branch.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function RestaurantOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}
