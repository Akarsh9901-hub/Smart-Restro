import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/config/env";

let cachedClient: GoogleGenAI | null = null;

/**
 * Returns a server-only GoogleGenAI client instance.
 */
export function getGeminiClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new Error("getGeminiClient() must only be called on the server");
  }

  if (!cachedClient) {
    const { GEMINI_API_KEY } = getServerEnv();
    cachedClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }

  return cachedClient;
}

/**
 * Resolves the configured Gemini model identifier from environment or explicit override.
 * Avoids hardcoding an assumed model version.
 */
export function resolveGeminiModel(overrideModel?: string): string {
  const { GEMINI_MODEL } = getServerEnv();
  const model = overrideModel?.trim() || GEMINI_MODEL?.trim();

  if (!model) {
    throw new Error(
      "GEMINI_MODEL is not configured. Set GEMINI_MODEL in your environment or pass an explicit model identifier."
    );
  }

  return model;
}
