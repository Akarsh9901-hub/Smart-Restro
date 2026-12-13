import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loader2, UtensilsCrossed } from "lucide-react";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { SupabaseSetupNotice } from "@/components/shared/supabase-setup-notice";
import type { CompleteOnboardingInput } from "@/lib/validation/onboarding-schema";

async function OnboardingContent() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <SupabaseSetupNotice />
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirectTo=/onboarding");
  }

  const { data: membership } = await supabase
    .from("memberships")
    .select("tenant_id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  if (membership?.tenant_id) {
    redirect("/restaurant");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.onboarding_completed) {
    redirect("/restaurant");
  }

  const draft =
    (profile?.onboarding_draft as Partial<CompleteOnboardingInput> | null) ??
    {};

  const initialData: Partial<CompleteOnboardingInput> = {
    ...draft,
    ownerName:
      draft.ownerName ??
      profile?.full_name ??
      (user.user_metadata?.full_name as string | undefined) ??
      "",
    email: draft.email ?? profile?.email ?? user.email ?? "",
    phone:
      draft.phone ??
      profile?.phone ??
      (user.user_metadata?.phone as string | undefined) ??
      "",
  };

  return (
    <OnboardingWizard
      userId={user.id}
      initialStep={profile?.onboarding_step ?? 1}
      initialData={initialData}
    />
  );
}

export default function OnboardingPage() {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5 font-semibold">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <UtensilsCrossed className="size-5" />
            </div>
            <span className="text-lg tracking-tight">Smart Restro</span>
          </div>
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-20">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          }
        >
          <OnboardingContent />
        </Suspense>
      </main>
    </div>
  );
}
