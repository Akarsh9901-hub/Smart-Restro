import { LOW_CONFIDENCE_THRESHOLD } from "@/constants";
import { getGeminiClient, resolveGeminiModel } from "@/lib/ai/gemini";
import {
  buildTextMenuExtractionPrompt,
  buildVisionMenuExtractionPrompt,
  MENU_EXTRACTION_SYSTEM_PROMPT,
} from "@/lib/ai/prompts";
import { preprocessMenuImage } from "@/lib/image/processor";
import { extractTextFromPdf } from "@/lib/pdf/parser";
import { extractedMenuResultSchema } from "@/lib/validation/menu-schema";
import type {
  ExtractedMenuCategory,
  ExtractedMenuItem,
  ExtractedMenuResult,
  ExtractionSummary,
  MenuExtractionError,
} from "@/types/menu";

export interface ExistingMenuItemReference {
  id: string;
  name: string;
}

export interface DuplicateMatch {
  categoryName: string;
  itemName: string;
  existingItemId: string;
  existingItemName: string;
  similarityScore: number;
}

export interface ExtractionOptions {
  model?: string;
}

function createExtractionError(
  code: MenuExtractionError["code"],
  message: string,
  cause?: unknown
): MenuExtractionError {
  return { code, message, cause };
}

function parseAndValidateJson(rawResponseText: string): ExtractedMenuResult {
  const cleaned = rawResponseText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  const parsed = JSON.parse(cleaned) as unknown;
  return extractedMenuResultSchema.parse(parsed);
}

function mergeCategories(
  target: ExtractedMenuCategory[],
  incoming: ExtractedMenuCategory[]
): ExtractedMenuCategory[] {
  const map = new Map<string, ExtractedMenuCategory>();

  for (const cat of target) {
    const key = cat.name.trim().toLowerCase();
    map.set(key, { ...cat, items: [...cat.items] });
  }

  for (const cat of incoming) {
    const key = cat.name.trim().toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.items.push(...cat.items);
      if (!existing.description && cat.description) {
        existing.description = cat.description;
      }
    } else {
      map.set(key, { ...cat, items: [...cat.items] });
    }
  }

  return Array.from(map.values());
}

/**
 * Extracts structured menu data from plain text (e.g. a digital PDF page).
 */
export async function extractMenuFromText(
  rawText: string,
  pageNumber = 1,
  options: ExtractionOptions = {}
): Promise<ExtractedMenuResult> {
  try {
    const ai = getGeminiClient();
    const model = resolveGeminiModel(options.model);

    const response = await ai.models.generateContent({
      model,
      contents: buildTextMenuExtractionPrompt(rawText, pageNumber),
      config: {
        systemInstruction: MENU_EXTRACTION_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) {
      throw createExtractionError(
        "AI_PROVIDER_ERROR",
        `Gemini returned an empty response for page ${pageNumber}`
      );
    }

    const validated = parseAndValidateJson(text);
    return {
      ...validated,
      categories: validated.categories.map((cat) => ({
        ...cat,
        items: cat.items.map((item) => ({
          ...item,
          source_page: item.source_page || pageNumber,
        })),
      })),
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      "message" in error
    ) {
      throw error;
    }

    throw createExtractionError(
      "VALIDATION_ERROR",
      error instanceof Error
        ? error.message
        : "Failed to extract and validate menu structure from text",
      error
    );
  }
}

/**
 * Extracts structured menu data from one or more menu images (JPG, PNG, WebP)
 * using Sharp preprocessing and Gemini Vision.
 */
export async function extractMenuFromImages(
  imageBuffers: Buffer[],
  options: ExtractionOptions = {}
): Promise<ExtractedMenuResult> {
  if (imageBuffers.length === 0) {
    throw createExtractionError(
      "UNSUPPORTED_FILE_TYPE",
      "At least one image buffer is required for vision extraction"
    );
  }

  const ai = getGeminiClient();
  const model = resolveGeminiModel(options.model);

  let categories: ExtractedMenuCategory[] = [];
  const detectedLanguages = new Set<string>();
  const warnings: string[] = [];

  for (let index = 0; index < imageBuffers.length; index += 1) {
    const pageIndex = index + 1;
    const processed = await preprocessMenuImage(imageBuffers[index]);
    const base64Image = processed.buffer.toString("base64");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: buildVisionMenuExtractionPrompt(pageIndex) },
            {
              inlineData: {
                mimeType: processed.mimeType,
                data: base64Image,
              },
            },
          ],
        },
      ],
      config: {
        systemInstruction: MENU_EXTRACTION_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) {
      warnings.push(`Image #${pageIndex} returned an empty response from Gemini.`);
      continue;
    }

    const pageResult = parseAndValidateJson(text);
    const normalizedCategories = pageResult.categories.map((cat) => ({
      ...cat,
      items: cat.items.map((item) => ({
        ...item,
        source_page: pageIndex,
      })),
    }));

    categories = mergeCategories(categories, normalizedCategories);
    pageResult.detected_languages.forEach((lang) => detectedLanguages.add(lang));
    warnings.push(...pageResult.warnings);
  }

  return {
    categories,
    detected_languages: Array.from(detectedLanguages),
    warnings,
  };
}

/**
 * Extracts structured menu data from a multi-page PDF buffer.
 * Uses PDF text extraction per page for digital PDFs and Gemini PDF document vision
 * fallback when a PDF is scanned / image-based.
 */
export async function extractMenuFromPdf(
  pdfBuffer: Buffer,
  options: ExtractionOptions = {}
): Promise<ExtractedMenuResult> {
  const parsedPdf = await extractTextFromPdf(pdfBuffer);

  if (parsedPdf.isLikelyScanned) {
    const ai = getGeminiClient();
    const model = resolveGeminiModel(options.model);
    const base64Pdf = pdfBuffer.toString("base64");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `This is a ${parsedPdf.totalPages}-page scanned menu PDF. Extract all categories, items, prices, variants, add_ons, and preserve source_page (1 to ${parsedPdf.totalPages}) for every item.`,
            },
            {
              inlineData: {
                mimeType: "application/pdf",
                data: base64Pdf,
              },
            },
          ],
        },
      ],
      config: {
        systemInstruction: MENU_EXTRACTION_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) {
      return {
        categories: [],
        detected_languages: [],
        warnings: ["Scanned PDF returned an empty response from Gemini."],
      };
    }

    return parseAndValidateJson(text);
  }

  let categories: ExtractedMenuCategory[] = [];
  const detectedLanguages = new Set<string>();
  const warnings: string[] = [];

  for (const page of parsedPdf.pages) {
    if (!page.hasExtractableText) {
      warnings.push(
        `Page ${page.pageNumber} had minimal selectable text and was skipped.`
      );
      continue;
    }

    const pageResult = await extractMenuFromText(
      page.text,
      page.pageNumber,
      options
    );
    categories = mergeCategories(categories, pageResult.categories);
    pageResult.detected_languages.forEach((lang) => detectedLanguages.add(lang));
    warnings.push(...pageResult.warnings);
  }

  return {
    categories,
    detected_languages: Array.from(detectedLanguages),
    warnings,
  };
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Computes item-level validation warnings for missing prices or low confidence.
 */
export function buildItemValidationWarnings(item: ExtractedMenuItem): string[] {
  const warnings: string[] = [];
  if (item.price === null && item.variants.length === 0) {
    warnings.push("Missing price");
  }
  if (item.confidence < LOW_CONFIDENCE_THRESHOLD) {
    warnings.push(`Low confidence (${Math.round(item.confidence * 100)}%)`);
  }
  return warnings;
}

/**
 * Detects potential duplicate items against an existing restaurant catalog
 * and within the extracted batch itself.
 */
export function findExistingCatalogMatch(
  itemName: string,
  existingItems: ExistingMenuItemReference[]
): ExistingMenuItemReference | null {
  const norm = normalizeName(itemName);
  if (!norm) return null;

  for (const existing of existingItems) {
    if (normalizeName(existing.name) === norm) {
      return existing;
    }
  }
  return null;
}

export function computeExtractionSummary(
  categoriesCount: number,
  items: Array<{
    price: number | null;
    variantsCount: number;
    confidence: number;
    isDuplicate: boolean;
  }>
): ExtractionSummary {
  let missingPrices = 0;
  let duplicateWarnings = 0;
  let itemsRequiringReview = 0;

  for (const item of items) {
    const hasMissingPrice = item.price === null && item.variantsCount === 0;
    const isLowConfidence = item.confidence < LOW_CONFIDENCE_THRESHOLD;
    if (hasMissingPrice) missingPrices += 1;
    if (item.isDuplicate) duplicateWarnings += 1;
    if (hasMissingPrice || isLowConfidence || item.isDuplicate) {
      itemsRequiringReview += 1;
    }
  }

  return {
    totalCategories: categoriesCount,
    totalItems: items.length,
    recognizedItems: items.length - itemsRequiringReview,
    itemsRequiringReview,
    duplicateWarnings,
    missingPrices,
  };
}
