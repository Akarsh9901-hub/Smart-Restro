export interface MenuCategory {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  name: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuVariant {
  id: string;
  tenant_id: string;
  menu_item_id: string;
  name: string;
  price: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface MenuAddon {
  id: string;
  tenant_id: string;
  menu_item_id: string;
  group_name: string;
  name: string;
  price: number;
  is_required: boolean;
  min_selection: number;
  max_selection: number;
  is_available: boolean;
}

export interface MenuItemWithRelations {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  category_id: string | null;
  name: string;
  description: string | null;
  base_price: number | null;
  dietary_type: "veg" | "non_veg" | "vegan" | "egg" | "unknown" | null;
  dietary_labels: string[];
  prep_time_minutes: number | null;
  image_url: string | null;
  is_available: boolean;
  is_published: boolean;
  sort_order: number;
  variants: MenuVariant[];
  addons: MenuAddon[];
}
