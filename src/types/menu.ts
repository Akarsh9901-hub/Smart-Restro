export type MenuImportSourceType = "pdf" | "image" | "multi_image";

export type MenuImportJobStatus =
  | "uploaded"
  | "processing"
  | "extracted"
  | "review_pending"
  | "approved"
  | "published"
  | "failed";

export type FoodType =
  | "vegetarian"
  | "non_vegetarian"
  | "vegan"
  | "egg"
  | "unknown";

export type DuplicateResolution =
  | "pending"
  | "merge"
  | "keep_separate"
  | "skip";

export type ReviewStatus = "pending" | "approved" | "rejected" | "edited";

export interface ExtractedMenuVariant {
  name: string;
  size: string | null;
  portion: string | null;
  price: number | null;
}

export interface ExtractedMenuAddon {
  name: string;
  price: number | null;
}

export interface ExtractedMenuItem {
  name: string;
  price: number | null;
  description: string | null;
  food_type: FoodType;
  dietary_labels: string[];
  original_language: string | null;
  variants: ExtractedMenuVariant[];
  add_ons: ExtractedMenuAddon[];
  source_page: number;
  confidence: number;
}

export interface ExtractedMenuCategory {
  name: string;
  description: string | null;
  items: ExtractedMenuItem[];
}

export interface ExtractedMenuResult {
  categories: ExtractedMenuCategory[];
  detected_languages: string[];
  warnings: string[];
}

export interface ExtractionSummary {
  totalCategories: number;
  totalItems: number;
  recognizedItems: number;
  itemsRequiringReview: number;
  duplicateWarnings: number;
  missingPrices: number;
}

export interface MenuImportJobRecord {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  source_type: MenuImportSourceType;
  file_urls: string[];
  status: MenuImportJobStatus;
  detected_languages: string[];
  extraction_summary: ExtractionSummary | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface MenuImportItemRecord {
  id: string;
  tenant_id: string;
  job_id: string;
  category_name: string | null;
  category_description: string | null;
  item_name: string;
  description: string | null;
  price: number | null;
  currency: string | null;
  dietary_type: string | null;
  dietary_labels: string[];
  original_language: string | null;
  source_page: number;
  variants: ExtractedMenuVariant[];
  addons: ExtractedMenuAddon[];
  confidence_score: number;
  validation_warnings: string[];
  is_duplicate: boolean;
  duplicate_of_item_id: string | null;
  duplicate_resolution: DuplicateResolution;
  review_status: ReviewStatus;
  is_selected: boolean;
}

export interface MenuExtractionError {
  code:
    | "UNSUPPORTED_FILE_TYPE"
    | "FILE_TOO_LARGE"
    | "PAGE_LIMIT_EXCEEDED"
    | "PDF_PARSE_ERROR"
    | "IMAGE_PROCESS_ERROR"
    | "AI_PROVIDER_ERROR"
    | "VALIDATION_ERROR"
    | "MISSING_CONFIGURATION";
  message: string;
  cause?: unknown;
}
