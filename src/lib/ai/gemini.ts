import { GoogleGenAI } from "@google/genai";
import { getGeminiEnv } from "@/config/env";

let cachedClient: GoogleGenAI | null = null;

export interface GeminiDiagnostics {
  apiKeyConfigured: "YES" | "NO";
  modelConfigured: "YES" | "NO";
  clientInitialized: "YES" | "NO";
  model: string | null;
}

/**
 * Returns a server-only GoogleGenAI client instance (singleton).
 */
export function getGeminiClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new Error("getGeminiClient() must only be called on the server");
  }

  if (!cachedClient) {
    const { GEMINI_API_KEY } = getGeminiEnv();
    cachedClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }

  return cachedClient;
}

/**
 * Resolves the configured Gemini model identifier from environment or explicit override.
 * Avoids hardcoding an assumed model version.
 */
export function resolveGeminiModel(overrideModel?: string): string {
  const { GEMINI_MODEL } = getGeminiEnv();
  const model = overrideModel?.trim() || GEMINI_MODEL?.trim();

  if (!model) {
    throw new Error(
      "GEMINI_MODEL is not configured. Set GEMINI_MODEL in .env.local or pass an explicit model identifier."
    );
  }

  return model;
}

/**
 * Safe server-side diagnostics reporting Gemini configuration status
 * without exposing any API keys or secret values.
 */
export function getGeminiDiagnostics(): GeminiDiagnostics {
  if (typeof window !== "undefined") {
    throw new Error("getGeminiDiagnostics() must only be called on the server");
  }

  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const rawModel = process.env.GEMINI_MODEL?.trim() || null;
  let clientReady = Boolean(cachedClient);

  if (!clientReady && hasApiKey && rawModel) {
    try {
      getGeminiClient();
      clientReady = Boolean(cachedClient);
    } catch {
      clientReady = false;
    }
  }

  return {
    apiKeyConfigured: hasApiKey ? "YES" : "NO",
    modelConfigured: rawModel ? "YES" : "NO",
    clientInitialized: clientReady ? "YES" : "NO",
    model: rawModel,
  };
}
