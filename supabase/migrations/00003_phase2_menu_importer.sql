-- ============================================================================
-- Smart Restro: Phase 2 - AI Menu Importer Storage & Staging Enhancements
-- ============================================================================

-- 1. Extend menu_import_items for full Phase 2 review & duplicate resolution
ALTER TABLE public.menu_import_items
  ADD COLUMN IF NOT EXISTS category_description TEXT,
  ADD COLUMN IF NOT EXISTS dietary_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS original_language TEXT,
  ADD COLUMN IF NOT EXISTS source_page INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS validation_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS duplicate_resolution TEXT NOT NULL DEFAULT 'pending' CHECK (
    duplicate_resolution IN ('pending', 'merge', 'keep_separate', 'skip')
  ),
  ADD COLUMN IF NOT EXISTS is_selected BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_menu_import_items_job_review
  ON public.menu_import_items(tenant_id, job_id, review_status);

-- 2. Private storage bucket for uploaded menu PDFs and photographs
INSERT INTO storage.buckets (id, name, public)
VALUES ('menu-imports', 'menu-imports', FALSE)
ON CONFLICT (id) DO NOTHING;

-- Tenant-isolated storage policies: path format is {tenant_id}/{job_id}/{filename}
CREATE POLICY menu_imports_tenant_select ON storage.objects
  FOR SELECT USING (
    bucket_id = 'menu-imports'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_access(((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY menu_imports_tenant_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'menu-imports'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager'])
  );

CREATE POLICY menu_imports_tenant_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'menu-imports'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager'])
  );
