import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { completeOnboardingSchema } from "@/lib/validation/onboarding-schema";

const saveDraftSchema = z.object({
  step: z.number().int().min(1).max(5),
  draft: z.record(z.string(), z.unknown()),
  ownerName: z.string().optional(),
  phone: z.string().optional(),
});

function slugifyRestaurantName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || "restaurant"}-${suffix}`;
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json(
      { error: profileError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
    },
    profile,
  });
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = saveDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid onboarding draft payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { step, draft, ownerName, phone } = parsed.data;

  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({
      id: user.id,
      email: user.email ?? "",
      full_name: ownerName ?? undefined,
      phone: phone ?? undefined,
      onboarding_step: step,
      onboarding_draft: draft,
    });

  if (profileError) {
    return NextResponse.json(
      { error: profileError.message },
      { status: 500 }
    );
  }

  if (ownerName || phone) {
    await supabase
      .from("users")
      .update({
        ...(ownerName ? { full_name: ownerName } : {}),
        ...(phone ? { phone } : {}),
      })
      .eq("id", user.id);
  }

  return NextResponse.json({ saved: true, step });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = completeOnboardingSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Please complete all required onboarding fields.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;

  const { data: rpcResult, error: rpcError } = await supabase.rpc(
    "complete_restaurant_onboarding",
    {
      p_owner_name: data.ownerName,
      p_email: user.email ?? data.email,
      p_phone: data.phone,
      p_restaurant_name: data.restaurantName,
      p_slug: slugifyRestaurantName(data.restaurantName),
      p_restaurant_type: data.restaurantType,
      p_logo_url: data.logoUrl ?? "",
      p_contact_number: data.contactNumber,
      p_address: data.address,
      p_city: data.city,
      p_state: data.state,
      p_postal_code: data.postalCode,
      p_country: data.country,
      p_currency: data.currency,
      p_timezone: data.timezone,
      p_business_timings: data.businessTimings,
      p_branch_name: data.branchName,
      p_branch_code: data.branchCode,
      p_branch_address: data.branchAddress,
      p_branch_city: data.branchCity,
      p_branch_state: data.branchState,
      p_branch_postal_code: data.branchPostalCode,
      p_branch_country: data.branchCountry,
      p_branch_phone: data.branchPhone,
      p_branch_email: data.branchEmail,
    }
  );

  if (rpcError) {
    return NextResponse.json(
      { error: rpcError.message },
      { status: 500 }
    );
  }

  const resultObj = (rpcResult ?? {}) as {
    tenant_id?: string;
    branch_id?: string;
    completed?: boolean;
    already_completed?: boolean;
  };

  if (!resultObj.tenant_id) {
    return NextResponse.json(
      { error: "Onboarding RPC did not return a tenant ID." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    tenantId: resultObj.tenant_id,
    branchId: resultObj.branch_id,
    completed: Boolean(resultObj.completed || resultObj.already_completed),
    alreadyCompleted: Boolean(resultObj.already_completed),
  });
}
