import Link from "next/link";
import {
  ArrowRight,
  Building2,
  ChefHat,
  QrCode,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <UtensilsCrossed className="size-5" />
            </div>
            <span className="text-lg tracking-tight">Smart Restro</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 text-center">
          <Badge variant="secondary" className="mb-4">
            Multi-Tenant Restaurant SaaS
          </Badge>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Run every branch, menu, and kitchen order from one unified platform
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Smart Restro combines multi-tenant restaurant operations, AI-powered
            menu importing, and QR dining automation with enterprise-grade
            security.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link href="/register">
              <Button size="lg">
                Register Your Restaurant
                <ArrowRight className="ml-2 size-4" />
              </Button>
            </Link>
            <Link href="/restaurant">
              <Button variant="outline" size="lg">
                Open Dashboard
              </Button>
            </Link>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <ShieldCheck className="size-6 text-primary mb-2" />
                <CardTitle className="text-base">Tenant Isolation</CardTitle>
                <CardDescription>
                  Strict server &amp; PostgreSQL RLS boundaries per restaurant
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Role-based access for Owners, Managers, Kitchen Staff, and
                Waiters.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Building2 className="size-6 text-primary mb-2" />
                <CardTitle className="text-base">Multi-Branch Ready</CardTitle>
                <CardDescription>
                  Manage multiple outlets and branch managers seamlessly
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Guided 5-step onboarding with persistent draft saving.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <Sparkles className="size-6 text-primary mb-2" />
                <CardTitle className="text-base">AI Menu Importer</CardTitle>
                <CardDescription>
                  Extract structured menus from PDFs and photos with Gemini
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Owner review &amp; approval workflow before publishing live.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 mb-2 text-primary">
                  <QrCode className="size-6" />
                  <ChefHat className="size-6" />
                </div>
                <CardTitle className="text-base">QR &amp; Kitchen Flow</CardTitle>
                <CardDescription>
                  Table QR ordering synced directly to kitchen displays
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Built on Next.js App Router and Supabase Realtime.
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
