import { createClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/config/env";

/**
 * Creates a privileged Supabase admin client using the service role key.
 * Bypasses Row Level Security (RLS). Must ONLY be used in trusted server-side contexts.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient() must never be called in the browser");
  }

  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } =
    getServerEnv();

  return createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
