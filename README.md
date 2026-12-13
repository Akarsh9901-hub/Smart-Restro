# Smart Restro

Smart Restro is a multi-tenant Restaurant Management SaaS platform featuring AI-powered menu importing (PDF and image vision extraction) and QR-based dining automation.

## Technology Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide React
- **Backend:** Next.js Route Handlers, Server-side TypeScript, Zod validation
- **Database & Auth:** PostgreSQL via Supabase (Auth, Storage, Realtime, Row Level Security)
- **AI & Document Processing:** Google Gemini API (`@google/genai`), `pdfjs-dist`, `sharp`
- **Forms, Tables & Utilities:** React Hook Form, TanStack Table, React Dropzone, Recharts, QRCode, Sonner, date-fns, uuid

## Environment Setup

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your Supabase and Gemini credentials in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `GEMINI_API_KEY` (server-only)
   - `GEMINI_MODEL` (configurable Gemini model identifier)

## Development Commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run ESLint
npm run lint

# Run TypeScript type check
npx tsc --noEmit

# Build for production
npm run build
```

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [Database & RLS Design](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [AI Menu Importer](docs/AI-MENU-IMPORTER.md)
- [Installation Guide](docs/INSTALLATION.md)
