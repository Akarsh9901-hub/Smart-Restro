-- ============================================================================
-- Smart Restro: Phase 3B - Smart QR Code Management & Public Menu Resolution
-- ============================================================================

-- 1. Extend restaurant_tables
ALTER TABLE public.restaurant_tables
  ADD COLUMN IF NOT EXISTS table_name TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 2. Extend qr_codes with explicit lifecycle status & scan counters
ALTER TABLE public.qr_codes
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'disabled', 'revoked')
  ),
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS scan_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_scanned_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_qr_codes_token ON public.qr_codes(code_token);

-- 3. Create qr_scan_events for privacy-safe analytics
CREATE TABLE IF NOT EXISTS public.qr_scan_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_id UUID NOT NULL REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  qr_code_id UUID NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
  session_hash TEXT NOT NULL,
  scanned_date DATE NOT NULL DEFAULT CURRENT_DATE,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (qr_code_id, session_hash, scanned_date)
);

CREATE INDEX IF NOT EXISTS idx_qr_scan_events_tenant_date
  ON public.qr_scan_events(tenant_id, scanned_date);
CREATE INDEX IF NOT EXISTS idx_qr_scan_events_branch
  ON public.qr_scan_events(tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_qr_scan_events_table
  ON public.qr_scan_events(tenant_id, table_id);

ALTER TABLE public.qr_scan_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY qr_scan_events_tenant_select ON public.qr_scan_events
  FOR SELECT USING (public.has_tenant_access(tenant_id));

GRANT SELECT ON public.qr_scan_events TO authenticated;

-- 4. Public QR Resolution RPC (exposes ONLY minimum public menu & branding)
CREATE OR REPLACE FUNCTION public.resolve_qr_menu(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr RECORD;
  v_categories JSONB;
  v_items JSONB;
BEGIN
  SELECT
    q.id AS qr_id,
    q.status AS qr_status,
    q.is_active AS qr_is_active,
    t.id AS table_id,
    t.table_number,
    t.table_name,
    t.is_active AS table_is_active,
    b.id AS branch_id,
    b.name AS branch_name,
    b.is_active AS branch_is_active,
    ten.id AS tenant_id,
    ten.name AS restaurant_name,
    ten.restaurant_type,
    ten.logo_url,
    ten.currency,
    ten.is_active AS tenant_is_active
  INTO v_qr
  FROM public.qr_codes q
  JOIN public.restaurant_tables t ON t.id = q.table_id
  JOIN public.branches b ON b.id = q.branch_id
  JOIN public.tenants ten ON ten.id = q.tenant_id
  WHERE q.code_token = p_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'invalid');
  END IF;

  IF v_qr.qr_status = 'revoked' THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'revoked');
  END IF;

  IF v_qr.qr_status = 'disabled' OR v_qr.qr_is_active = FALSE OR v_qr.table_is_active = FALSE THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'disabled');
  END IF;

  IF v_qr.branch_is_active = FALSE OR v_qr.tenant_is_active = FALSE THEN
    RETURN jsonb_build_object('valid', FALSE, 'reason', 'unavailable');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'description', c.description,
        'image_url', c.image_url,
        'sort_order', c.sort_order,
        'is_active', c.is_active
      )
      ORDER BY c.sort_order ASC, c.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_categories
  FROM public.categories c
  WHERE c.tenant_id = v_qr.tenant_id
    AND c.is_active = TRUE
    AND (c.branch_id IS NULL OR c.branch_id = v_qr.branch_id);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'category_id', m.category_id,
        'name', m.name,
        'description', m.description,
        'base_price', m.base_price,
        'dietary_type', m.dietary_type,
        'dietary_labels', m.dietary_labels,
        'prep_time_minutes', m.prep_time_minutes,
        'image_url', m.image_url,
        'is_available', m.is_available,
        'sort_order', m.sort_order,
        'variants', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', v.id,
              'name', v.name,
              'price', v.price,
              'is_default', v.is_default,
              'is_available', v.is_available,
              'sort_order', v.sort_order
            )
            ORDER BY v.sort_order ASC
          )
          FROM public.menu_variants v
          WHERE v.menu_item_id = m.id AND v.is_available = TRUE
        ), '[]'::jsonb),
        'addons', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', a.id,
              'group_name', a.group_name,
              'name', a.name,
              'price', a.price,
              'is_required', a.is_required,
              'min_selection', a.min_selection,
              'max_selection', a.max_selection,
              'is_available', a.is_available
            )
          )
          FROM public.menu_addons a
          WHERE a.menu_item_id = m.id AND a.is_available = TRUE
        ), '[]'::jsonb)
      )
      ORDER BY m.sort_order ASC, m.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.menu_items m
  WHERE m.tenant_id = v_qr.tenant_id
    AND m.is_published = TRUE
    AND (m.branch_id IS NULL OR m.branch_id = v_qr.branch_id);

  RETURN jsonb_build_object(
    'valid', TRUE,
    'restaurant_name', v_qr.restaurant_name,
    'restaurant_type', v_qr.restaurant_type,
    'logo_url', v_qr.logo_url,
    'currency', v_qr.currency,
    'branch_name', v_qr.branch_name,
    'table_number', v_qr.table_number,
    'table_name', v_qr.table_name,
    'categories', v_categories,
    'items', v_items
  );
END;
$$;

-- 5. Privacy-safe QR Scan Recording RPC (deduplicated per session_hash per day)
CREATE OR REPLACE FUNCTION public.record_qr_scan(p_token TEXT, p_session_hash TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr RECORD;
  v_inserted_id UUID;
BEGIN
  SELECT q.id, q.tenant_id, q.branch_id, q.table_id, q.status, q.is_active
  INTO v_qr
  FROM public.qr_codes q
  JOIN public.restaurant_tables t ON t.id = q.table_id
  JOIN public.branches b ON b.id = q.branch_id
  JOIN public.tenants ten ON ten.id = q.tenant_id
  WHERE q.code_token = p_token
    AND q.status = 'active'
    AND q.is_active = TRUE
    AND t.is_active = TRUE
    AND b.is_active = TRUE
    AND ten.is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.qr_scan_events (
    tenant_id, branch_id, table_id, qr_code_id, session_hash, scanned_date
  )
  VALUES (
    v_qr.tenant_id, v_qr.branch_id, v_qr.table_id, v_qr.id, p_session_hash, CURRENT_DATE
  )
  ON CONFLICT (qr_code_id, session_hash, scanned_date) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL THEN
    UPDATE public.qr_codes
    SET scan_count = scan_count + 1,
        last_scanned_at = NOW()
    WHERE id = v_qr.id;
  END IF;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_qr_menu(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_qr_scan(TEXT, TEXT) TO anon, authenticated;
