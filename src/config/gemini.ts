import { GoogleGenAI } from "@google/genai";
import { env } from "./env";

let geminiClient: GoogleGenAI | null = null;

export const GEMINI_MODEL = "gemini-3.5-flash-lite";

/**
 * GEMINI_API_KEY কনফিগার করা না থাকলে ক্র্যাশ না করে null রিটার্ন করে,
 * যাতে AI সার্ভিস স্বয়ংক্রিয়ভাবে deterministic fallback ব্যবহার করতে পারে
 */
export const getGeminiClient = (): GoogleGenAI | null => {
    const apiKey = env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
        return null;
    }

    if (!geminiClient) {
        const isVertexExpressKey = apiKey.startsWith("AQ.");
        geminiClient = new GoogleGenAI(
            isVertexExpressKey ? { vertexai: true, apiKey } : { apiKey }
        );
    }

    return geminiClient;
};

