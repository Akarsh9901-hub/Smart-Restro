-- ============================================================================
-- Smart Restro: Phase 3A - Complete Restaurant Menu Management System
-- ============================================================================

-- 1. Extend categories with image_url
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Extend menu_items with dietary_labels, prep_time_minutes, availability_schedule
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS dietary_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS prep_time_minutes INTEGER CHECK (prep_time_minutes IS NULL OR prep_time_minutes >= 0),
  ADD COLUMN IF NOT EXISTS availability_schedule JSONB;

-- 3. Extend menu_variants with sort_order
ALTER TABLE public.menu_variants
  ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

-- 4. Extend menu_addons with add-on group metadata
ALTER TABLE public.menu_addons
  ADD COLUMN IF NOT EXISTS group_name TEXT NOT NULL DEFAULT 'Extras',
  ADD COLUMN IF NOT EXISTS is_required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS min_selection INTEGER NOT NULL DEFAULT 0 CHECK (min_selection >= 0),
  ADD COLUMN IF NOT EXISTS max_selection INTEGER NOT NULL DEFAULT 1 CHECK (max_selection >= 1);

-- 5. Public storage bucket for food and category photographs
INSERT INTO storage.buckets (id, name, public)
VALUES ('menu-images', 'menu-images', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY menu_images_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'menu-images');

CREATE POLICY menu_images_tenant_insert ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'menu-images'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager'])
  );

CREATE POLICY menu_images_tenant_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'menu-images'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager'])
  );

CREATE POLICY menu_images_tenant_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'menu-images'
    AND auth.uid() IS NOT NULL
    AND public.has_tenant_role(((storage.foldername(name))[1])::uuid, ARRAY['owner', 'manager'])
  );
