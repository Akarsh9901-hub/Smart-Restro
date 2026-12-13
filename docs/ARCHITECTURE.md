# Smart Restro Architecture

## Overview

Smart Restro is designed as a multi-tenant SaaS application built on Next.js App Router and Supabase PostgreSQL. Every restaurant organization is modeled as a `tenant` with one or more `branches`.

## Module Separation

- `src/app/(marketing)/` — Public landing and pricing pages.
- `src/app/(auth)/` — Authentication flows (sign-in, sign-up, password reset).
- `src/app/super-admin/` — Platform administration for managing tenants and subscriptions.
- `src/app/restaurant/` — Restaurant owner, manager, cashier, and kitchen staff portals.
- `src/app/customer/` — QR-based customer ordering and live order tracking.
- `src/app/api/` — Server-side Route Handlers for AI menu import, orders, payments, and webhooks.

## Multi-Tenant Design

1. **Server-Side Resolution:** `src/lib/tenant/resolve-tenant.ts` verifies the authenticated user via Supabase Auth and resolves their active `memberships` record (or `is_super_admin` status).
2. **Zero Client Trust:** Client-supplied `tenant_id` values are never trusted without server-side membership verification.
3. **RBAC:** `src/lib/auth/roles.ts` and `src/lib/tenant/permissions.ts` enforce role-based permissions (`super_admin`, `owner`, `manager`, `cashier`, `waiter`, `kitchen_staff`).
4. **Database Isolation:** PostgreSQL Row Level Security (RLS) enforces tenant boundaries at the database layer.

## Data Flow

1. Browser requests hit Next.js App Router pages or Route Handlers.
2. Server handlers validate payloads with Zod (`src/lib/validation/`).
3. Tenant context is resolved via `resolveTenantContext()`.
4. Queries execute through the session-scoped Supabase server client (`src/lib/supabase/server.ts`) under RLS, or the privileged admin client (`src/lib/supabase/admin.ts`) only for verified system/webhook operations.
