# Planned API Endpoints

All API routes are located under `src/app/api/` and enforce server-side authentication, tenant resolution, and Zod input validation.

## AI Menu Importer

- `POST /api/ai-menu/upload`
  - Accepts multipart PDF or image uploads (`PDF`, `JPG`, `JPEG`, `PNG`, `WebP`).
  - Stores source files in Supabase Storage and creates a `menu_import_jobs` record with status `uploaded`.
- `POST /api/ai-menu/extract`
  - Triggers PDF text extraction (`src/lib/pdf/parser.ts`) and/or image preprocessing (`src/lib/image/processor.ts`) + Gemini extraction (`src/lib/ai/extraction.ts`).
  - Validates output with `extractedMenuResultSchema` and stores draft items in `menu_import_items` with status `review_pending`.
- `POST /api/ai-menu/publish`
  - Validates owner approval (`publishApprovalSchema`).
  - Publishes approved `menu_import_items` into `categories`, `menu_items`, `menu_variants`, and `menu_addons`.

## Orders, Payments & Webhooks

- `GET / POST /api/orders` — List and create tenant/branch-scoped orders.
- `POST /api/payments` — Record or initiate payment transactions linked to orders and invoices.
- `POST /api/webhooks` — Handle verified external payment or subscription provider webhooks using `createAdminClient()`.
