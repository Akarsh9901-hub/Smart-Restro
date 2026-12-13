# Database & Row Level Security (RLS)

The foundational migration lives at `supabase/migrations/00001_initial_schema.sql`.

## Core Tables

| Domain | Tables |
| :--- | :--- |
| **Tenancy & Auth** | `tenants`, `branches`, `users`, `memberships`, `staff`, `subscriptions` |
| **Dining & QR** | `restaurant_tables`, `qr_codes` |
| **Menu Catalog** | `categories`, `menu_items`, `menu_variants`, `menu_addons` |
| **AI Menu Importer** | `menu_import_jobs`, `menu_import_items` |
| **Orders & Billing** | `orders`, `order_items`, `order_status_history`, `invoices`, `payments` |
| **Inventory & Feedback** | `inventory`, `recipes`, `feedback` |

## Tenant Isolation

- Every restaurant-owned table includes `tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE`.
- Branch-scoped tables also include `branch_id UUID REFERENCES public.branches(id)`.
- All primary keys use `UUID` (`gen_random_uuid()`).
- Composite indexes on `(tenant_id, ...)` support fast tenant-scoped queries.

## RLS Policies

Three `SECURITY DEFINER` helper functions power RLS across all 22 tables:

- `public.is_super_admin()` — Checks `public.users.is_super_admin` for `auth.uid()`.
- `public.has_tenant_access(target_tenant_id)` — Verifies an active `memberships` row for `auth.uid()` or super-admin status.
- `public.has_tenant_role(target_tenant_id, allowed_roles)` — Verifies active membership with one of the specified roles.

All 22 tables have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` enabled with `SELECT` and role-restricted write policies.
