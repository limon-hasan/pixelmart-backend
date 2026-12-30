import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const isValidHttpOriginList = (val: string): boolean => {
    const origins = val
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    if (origins.length === 0) return false;

    return origins.every((origin) => {
        try {
            const parsed = new URL(origin);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
            return false;
        }
    });
};

const envSchema = z.object({
    PORT: z.coerce.number().default(5000),
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    CLIENT_URL: z
        .string()
        .default("http://localhost:3000")
        .refine(
            isValidHttpOriginList,
            "CLIENT_URL must contain valid comma-separated http(s) URLs"
        ),
    BETTER_AUTH_URL: z
        .string()
        .url("BETTER_AUTH_URL must be a valid URL")
        .default("http://localhost:5000"),
    BETTER_AUTH_SECRET: z
        .string()
        .min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    GOOGLE_CLIENT_ID: z.string().default(""),
    GOOGLE_CLIENT_SECRET: z.string().default(""),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    SUPABASE_URL: z.string().default(""),
    SUPABASE_SERVICE_ROLE_KEY: z.string().default(""),
    SUPABASE_BUCKET: z.string().default("pixelmart-assets"),
    GEMINI_API_KEY: z.string().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error("❌ Invalid environment variables:", parsed.error.issues);
    process.exit(1);
}

export const env = parsed.data;
