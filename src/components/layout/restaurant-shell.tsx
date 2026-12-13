"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ChefHat,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  Receipt,
  Settings,
  UserCheck,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { BranchRecord, MembershipRole } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const NAV_ITEMS = [
  { label: "Overview", href: "/restaurant", icon: LayoutDashboard },
  { label: "Branches", href: "/restaurant/branches", icon: GitBranch },
  { label: "Menu Management", href: "/restaurant/menu", icon: BookOpen },
  { label: "QR Management", href: "/restaurant/qr", icon: QrCode },
  { label: "Orders", href: "/restaurant/orders", icon: ClipboardList },
  { label: "Kitchen", href: "/restaurant/kitchen", icon: ChefHat },
  { label: "Billing", href: "/restaurant/billing", icon: Receipt },
  { label: "Inventory", href: "/restaurant/inventory", icon: Package },
  { label: "Staff", href: "/restaurant/staff", icon: UserCheck },
  { label: "Customers", href: "/restaurant/customers", icon: Users },
  { label: "Analytics", href: "/restaurant/analytics", icon: BarChart3 },
  { label: "Settings", href: "/restaurant/settings", icon: Settings },
] as const;

interface RestaurantShellProps {
  children: React.ReactNode;
  restaurantName: string;
  restaurantType: string;
  onboardingCompleted: boolean;
  userFullName: string;
  userEmail: string;
  userRole: MembershipRole;
  branches: BranchRecord[];
  activeBranchId: string | null;
}

function SidebarNav({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/restaurant"
            ? pathname === "/restaurant"
            : pathname.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Icon className="size-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function RestaurantShell({
  children,
  restaurantName,
  restaurantType,
  onboardingCompleted,
  userFullName,
  userEmail,
  userRole,
  branches,
  activeBranchId,
}: RestaurantShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<string>(
    activeBranchId ?? branches[0]?.id ?? ""
  );

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-muted/20">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-background lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b px-5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <UtensilsCrossed className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{restaurantName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {restaurantType}
            </p>
          </div>
        </div>
        <SidebarNav pathname={pathname} />
      </aside>

      {/* Main Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Toggle navigation menu"
                  />
                }
              >
                <Menu className="size-4" />
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0">
                <div className="flex h-16 items-center gap-2.5 border-b px-5">
                  <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <UtensilsCrossed className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {restaurantName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {restaurantType}
                    </p>
                  </div>
                </div>
                <SidebarNav
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            {branches.length > 0 && (
              <Select
                value={selectedBranch}
                onValueChange={(value) => {
                  if (value) setSelectedBranch(value);
                }}
              >
                <SelectTrigger className="w-[180px] sm:w-[220px]">
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name} ({branch.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Badge
              variant={onboardingCompleted ? "secondary" : "outline"}
              className="hidden sm:inline-flex items-center gap-1"
            >
              <CheckCircle2 className="size-3 text-emerald-600" />
              {onboardingCompleted ? "Setup Complete" : "Setup Pending"}
            </Badge>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="outline" size="sm" className="gap-2" />
              }
            >
              <span className="max-w-[120px] truncate font-medium">
                {userFullName || userEmail}
              </span>
              <Badge variant="secondary" className="text-[10px] uppercase">
                {userRole.replace("_", " ")}
              </Badge>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <p className="text-sm font-medium">{userFullName || "Account"}</p>
                <p className="text-xs font-normal text-muted-foreground truncate">
                  {userEmail}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSignOut}
                className="text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="mr-2 size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
