# Installation & Setup Guide

## Prerequisites

- **Node.js:** v20.19+ or v22.13+ recommended (tested on Node v22.12.0, npm 10.9.0)
- **Supabase Account:** Project with PostgreSQL, Auth, Storage, and Realtime enabled
- **Google AI Studio / Gemini API Key:** For AI menu extraction

## 1. Install Dependencies

```bash
npm install
```

## 2. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Populate the required values:

- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` — Your Supabase service role key (keep secret, server-only)
- `GEMINI_API_KEY` — Your Google Gemini API key (keep secret, server-only)
- `GEMINI_MODEL` — Target Gemini model identifier (e.g., `gemini-2.5-flash`)

## 3. Apply Database Migrations

Using the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Or run `supabase/migrations/00001_initial_schema.sql` directly in the Supabase SQL Editor.

## 4. Verify Local Setup

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## 5. Deployment Preparation

- Configure all environment variables in your hosting provider (e.g., Vercel).
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` to the browser.
- Ensure `.env.local` is not committed (excluded by `.gitignore`).
