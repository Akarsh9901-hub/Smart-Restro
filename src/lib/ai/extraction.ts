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
  DuplicateMatch,
  ExtractedMenuItem,
  ExtractedMenuResult,
  MenuExtractionError,
} from "@/types/menu";

export interface ExistingMenuItemReference {
  id: string;
  name: string;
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
  const trimmed = rawResponseText.trim();
  const parsed = JSON.parse(trimmed) as unknown;
  return extractedMenuResultSchema.parse(parsed);
}

/**
 * Extracts structured menu items from plain text (e.g., extracted from a digital PDF).
 */
export async function extractMenuFromText(
  rawText: string,
  pageNumber?: number,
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
        "Gemini returned an empty response for text menu extraction"
      );
    }

    return parseAndValidateJson(text);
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
      "Failed to extract and validate menu structure from text",
      error
    );
  }
}

/**
 * Extracts structured menu items from one or more menu images (JPG, PNG, WebP)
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

  const aggregated: ExtractedMenuResult = {
    detectedLanguages: [],
    categories: [],
    items: [],
    warnings: [],
  };

  for (let index = 0; index < imageBuffers.length; index += 1) {
    const processed = await preprocessMenuImage(imageBuffers[index]);
    const base64Image = processed.buffer.toString("base64");

    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            { text: buildVisionMenuExtractionPrompt(index + 1) },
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
      aggregated.warnings.push(
        `Image #${index + 1} returned an empty response from Gemini`
      );
      continue;
    }

    const pageResult = parseAndValidateJson(text);
    aggregated.detectedLanguages.push(...pageResult.detectedLanguages);
    aggregated.categories.push(...pageResult.categories);
    aggregated.items.push(
      ...pageResult.items.map((item) => ({
        ...item,
        sourcePage: item.sourcePage ?? index + 1,
      }))
    );
    aggregated.warnings.push(...pageResult.warnings);
  }

  aggregated.detectedLanguages = Array.from(
    new Set(aggregated.detectedLanguages)
  );
  aggregated.categories = Array.from(new Set(aggregated.categories));

  return aggregated;
}

/**
 * Extracts structured menu items from a multi-page PDF buffer.
 * Uses PDF text extraction for digital PDFs and flags scanned pages for vision fallback.
 */
export async function extractMenuFromPdf(
  pdfBuffer: Buffer,
  options: ExtractionOptions = {}
): Promise<ExtractedMenuResult> {
  const parsedPdf = await extractTextFromPdf(pdfBuffer);

  if (parsedPdf.isLikelyScanned) {
    return {
      detectedLanguages: [],
      categories: [],
      items: [],
      warnings: [
        "PDF appears to be scanned or image-based. Render pages to images and process via extractMenuFromImages().",
      ],
    };
  }

  const aggregated: ExtractedMenuResult = {
    detectedLanguages: [],
    categories: [],
    items: [],
    warnings: [],
  };

  for (const page of parsedPdf.pages) {
    if (!page.hasExtractableText) {
      aggregated.warnings.push(
        `Page ${page.pageNumber} had insufficient extractable text and may require vision extraction.`
      );
      continue;
    }

    const pageResult = await extractMenuFromText(
      page.text,
      page.pageNumber,
      options
    );
    aggregated.detectedLanguages.push(...pageResult.detectedLanguages);
    aggregated.categories.push(...pageResult.categories);
    aggregated.items.push(
      ...pageResult.items.map((item) => ({
        ...item,
        sourcePage: page.pageNumber,
      }))
    );
    aggregated.warnings.push(...pageResult.warnings);
  }

  aggregated.detectedLanguages = Array.from(
    new Set(aggregated.detectedLanguages)
  );
  aggregated.categories = Array.from(new Set(aggregated.categories));

  return aggregated;
}

/**
 * Computes average confidence score across extracted items (0 to 1).
 */
export function computeAverageConfidence(items: ExtractedMenuItem[]): number {
  if (items.length === 0) return 0;
  const total = items.reduce((sum, item) => sum + item.confidenceScore, 0);
  return Number((total / items.length).toFixed(3));
}

/**
 * Detects potential duplicate items against an existing restaurant catalog
 * using normalized string comparison.
 */
export function detectDuplicateMenuItems(
  extractedItems: ExtractedMenuItem[],
  existingItems: ExistingMenuItemReference[]
): DuplicateMatch[] {
  const normalizedExisting = existingItems.map((item) => ({
    ...item,
    normalized: item.name.trim().toLowerCase().replace(/\s+/g, " "),
  }));

  const matches: DuplicateMatch[] = [];

  extractedItems.forEach((extracted, index) => {
    const normExtracted = extracted.name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

    for (const existing of normalizedExisting) {
      if (normExtracted === existing.normalized) {
        matches.push({
          extractedItemIndex: index,
          extractedItemName: extracted.name,
          existingItemId: existing.id,
          existingItemName: existing.name,
          similarityScore: 1,
        });
        break;
      }
    }
  });

  return matches;
}
