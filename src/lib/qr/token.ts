import { randomBytes } from "crypto";

/**
 * Generates a cryptographically secure, URL-safe random token for QR codes.
 * Contains no tenant, branch, or database IDs.
 */
export function generateSecureQrToken(): string {
  return randomBytes(18).toString("base64url");
}
