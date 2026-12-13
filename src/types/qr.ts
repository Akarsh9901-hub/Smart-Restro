export type QrCodeStatus = "active" | "disabled" | "revoked";

export interface RestaurantTableRecord {
  id: string;
  tenant_id: string;
  branch_id: string;
  table_number: string;
  table_name: string | null;
  capacity: number;
  section: string | null;
  status: "available" | "occupied" | "reserved" | "inactive";
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface QrCodeRecord {
  id: string;
  tenant_id: string;
  branch_id: string;
  table_id: string | null;
  code_token: string;
  target_url: string;
  status: QrCodeStatus;
  is_active: boolean;
  revoked_at: string | null;
  scan_count: number;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TableWithQr extends RestaurantTableRecord {
  qr_code: QrCodeRecord | null;
}

export interface QrAnalyticsSummary {
  totalScans: number;
  uniqueSessions: number;
  dailyScans: Array<{ date: string; count: number }>;
  branchScans: Array<{ branchId: string; branchName: string; count: number }>;
  tableScans: Array<{ tableId: string; tableNumber: string; count: number }>;
}
