import { Construction } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  phaseLabel?: string;
}

export function ModulePlaceholder({
  title,
  description,
  phaseLabel = "Upcoming Phase",
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Badge variant="secondary">{phaseLabel}</Badge>
      </div>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Construction className="size-4 text-muted-foreground" />
            Module Ready for Implementation
          </CardTitle>
          <CardDescription>
            Tenant isolation, database tables, and role-based permissions for{" "}
            {title} are already provisioned in the Smart Restro foundation.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          This workspace route is protected by server-side authentication and
          multi-tenant RLS policies.
        </CardContent>
      </Card>
    </div>
  );
}
