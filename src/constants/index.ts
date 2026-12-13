export const ACCEPTED_MENU_FILE_TYPES = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
} as const;

export const MAX_MENU_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const LOW_CONFIDENCE_THRESHOLD = 0.75;
