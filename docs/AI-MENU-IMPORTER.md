# AI Menu Importer Pipeline

## Design Principles

- **Zero Hallucination:** Missing prices, descriptions, or ingredients are never invented; missing prices are stored as `null` for owner review.
- **Separation of Extraction and Publishing:** AI extraction writes only to staging tables (`menu_import_jobs`, `menu_import_items`). Publishing to live `menu_items` requires explicit restaurant owner approval.
- **Configurable Model:** The Gemini model identifier is resolved via `GEMINI_MODEL` in `src/lib/ai/gemini.ts`.

## Processing Flow

1. **Upload:** Restaurant owner/manager uploads PDF, JPG, JPEG, PNG, or WebP files (single or multi-page/multi-image).
2. **Preprocessing:**
   - **Digital PDFs:** `extractTextFromPdf()` in `src/lib/pdf/parser.ts` extracts per-page text via `pdfjs-dist`.
   - **Images / Scanned PDFs:** `preprocessMenuImage()` in `src/lib/image/processor.ts` normalizes orientation, resizes, and enhances contrast using `sharp`.
3. **Structured Extraction:** `src/lib/ai/extraction.ts` calls Google Gemini (`@google/genai`) with `MENU_EXTRACTION_SYSTEM_PROMPT` (`src/lib/ai/prompts.ts`), supporting English, Kannada, Hindi, and other regional scripts.
4. **Validation & Scoring:**
   - Responses are validated against `extractedMenuResultSchema` (`src/lib/validation/menu-schema.ts`).
   - `computeAverageConfidence()` calculates extraction confidence.
   - `detectDuplicateMenuItems()` flags items matching existing catalog entries.
5. **Review & Publish:** Owner reviews, edits, and approves items before publishing to the live menu.
