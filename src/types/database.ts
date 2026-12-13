export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type MembershipRole =
  | "super_admin"
  | "owner"
  | "manager"
  | "kitchen_staff"
  | "cashier"
  | "waiter";

export type RestaurantType =
  | "Cafe"
  | "Restaurant"
  | "Hotel"
  | "Bakery"
  | "Food Court"
  | "Cloud Kitchen"
  | "Fast Food"
  | "Other";

export interface DayTiming {
  open: string;
  close: string;
  closed: boolean;
}

export type BusinessTimings = Record<
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday",
  DayTiming
>;

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_super_admin: boolean;
  onboarding_step: number;
  onboarding_completed: boolean;
  onboarding_draft: Json;
  created_at: string;
  updated_at: string;
}

export interface TenantRecord {
  id: string;
  owner_user_id: string | null;
  name: string;
  slug: string;
  logo_url: string | null;
  restaurant_type: RestaurantType;
  contact_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  business_timings: BusinessTimings | Json;
  currency: string;
  timezone: string;
  onboarding_step: number;
  onboarding_completed: boolean;
  onboarding_draft: Json;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BranchRecord {
  id: string;
  tenant_id: string;
  name: string;
  code: string;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  manager_user_id: string | null;
  business_timings: BusinessTimings | Json;
  is_primary: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MembershipRecord {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  user_id: string;
  role: MembershipRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
