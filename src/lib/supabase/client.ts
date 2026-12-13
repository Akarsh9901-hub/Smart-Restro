import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv } from "@/config/env";

/**
 * Creates a Supabase client for use in Client Components and browser contexts.
 */
export function createClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } =
    getPublicEnv();

  return createBrowserClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}
