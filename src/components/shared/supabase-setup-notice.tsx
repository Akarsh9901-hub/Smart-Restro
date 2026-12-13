import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SupabaseSetupNotice() {
  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
          <AlertTriangle className="size-4 shrink-0" />
          Supabase Configuration Required
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <p>
          Supabase environment variables are not configured yet. Create{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
            .env.local
          </code>{" "}
          from{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
            .env.example
          </code>{" "}
          with:
        </p>
        <ul className="list-disc pl-5 font-mono text-xs space-y-1">
          <li>NEXT_PUBLIC_SUPABASE_URL</li>
          <li>NEXT_PUBLIC_SUPABASE_ANON_KEY</li>
          <li>SUPABASE_SERVICE_ROLE_KEY</li>
        </ul>
      </CardContent>
    </Card>
  );
}
