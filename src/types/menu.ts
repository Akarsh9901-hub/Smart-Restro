export type MenuImportSourceType = "pdf" | "image" | "multi_image";

export type MenuImportJobStatus =
  | "uploaded"
  | "processing"
  | "extracted"
  | "review_pending"
  | "approved"
  | "published"
  | "failed";

export type DietaryType = "veg" | "non_veg" | "vegan" | "egg" | "unknown";

export interface ExtractedMenuVariant {
  name: string;
  price: number | null;
}

export interface ExtractedMenuAddon {
  name: string;
  price: number | null;
}

export interface ExtractedMenuItem {
  categoryName: string | null;
  name: string;
  description: string | null;
  price: number | null;
  currency: string | null;
  dietaryType: DietaryType;
  variants: ExtractedMenuVariant[];
  addons: ExtractedMenuAddon[];
  confidenceScore: number;
  sourcePage?: number;
  notes?: string | null;
}

export interface ExtractedMenuResult {
  detectedLanguages: string[];
  categories: string[];
  items: ExtractedMenuItem[];
  warnings: string[];
}

export interface DuplicateMatch {
  extractedItemIndex: number;
  extractedItemName: string;
  existingItemId: string;
  existingItemName: string;
  similarityScore: number;
}

export interface MenuExtractionError {
  code:
    | "UNSUPPORTED_FILE_TYPE"
    | "PDF_PARSE_ERROR"
    | "IMAGE_PROCESS_ERROR"
    | "AI_PROVIDER_ERROR"
    | "VALIDATION_ERROR"
    | "MISSING_CONFIGURATION";
  message: string;
  cause?: unknown;
}
