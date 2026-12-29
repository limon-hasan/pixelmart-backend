import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

/**
 * multipart/form-data থেকে array ফিল্ড JSON string ('["a","b"]') অথবা
 * comma-separated string ('a, b') হিসেবে এলেও সঠিকভাবে string[]-এ রূপান্তর করে
 */
const parseStringArray = (val: unknown): unknown => {
    if (val === undefined || val === null || val === "") return undefined;
    if (Array.isArray(val)) return val;

    if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) return [];

        if (trimmed.startsWith("[")) {
            try {
                const parsed: unknown = JSON.parse(trimmed);
                if (Array.isArray(parsed)) return parsed;
            } catch {
                // JSON পার্স না হলে নিচে কমা দিয়ে স্প্লিট হবে
            }
        }

        return trimmed
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }

    return val;
};

const parseOptionalNullableNumber = (val: unknown): unknown => {
    if (val === undefined) return undefined;
    if (val === null || val === "" || val === "null") return null;
    return Number(val);
};

const licenseEnum = z.enum(["standard", "extended", "commercial"]);

const createProductBodySchema = z
    .object({
        title: z
            .string()
            .trim()
            .min(3, "Product title must be at least 3 characters")
            .max(120, "Product title cannot exceed 120 characters"),
        shortDescription: z
            .string()
            .trim()
            .min(10, "Short description must be at least 10 characters")
            .max(240, "Short description cannot exceed 240 characters"),
        description: z
            .string()
            .trim()
            .min(30, "Description must be at least 30 characters")
            .max(6000, "Description cannot exceed 6000 characters"),
        price: z.coerce
            .number()
            .min(1, "Minimum product price is $1")
            .max(10000, "Maximum product price is $10,000"),
        discountPrice: z
            .preprocess(
                parseOptionalNullableNumber,
                z
                    .number()
                    .min(0, "Discount price cannot be negative")
                    .nullable()
                    .optional()
            )
            .optional(),
        category: objectIdSchema,
        thumbnail: z
            .string()
            .trim()
            .url("Product thumbnail must be a valid image URL"),
        previewImages: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().url("Each preview image must be a valid URL"))
                    .max(6, "You can add up to 6 preview images")
                    .optional()
            )
            .transform((val) => val ?? []),
        liveDemoUrl: z
            .union([
                z.string().trim().url("Live demo URL must be a valid URL"),
                z.literal(""),
            ])
            .optional()
            .default(""),
        tags: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().min(1).max(30))
                    .max(10, "You can add up to 10 tags")
                    .optional()
            )
            .transform((val) => val ?? []),
        features: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().min(2).max(160))
                    .max(15, "You can add up to 15 highlights/features")
                    .optional()
            )
            .transform((val) => val ?? []),
        version: z
            .string()
            .trim()
            .min(1, "Version cannot be empty")
            .max(20, "Version cannot exceed 20 characters")
            .optional()
            .default("1.0.0"),
        licenseType: licenseEnum.optional().default("standard"),
    })
    .superRefine((data, ctx) => {
        if (
            typeof data.discountPrice === "number" &&
            data.discountPrice >= data.price
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["discountPrice"],
                message: "Discount price must be lower than the regular price",
            });
        }
    });

// Update স্কিমায় ডিফল্ট ভ্যালু রাখা হয়নি যাতে যেসব ফিল্ড পাঠানো হয়নি সেগুলো ওভাররাইট না হয়
const updateProductBodySchema = z
    .object({
        title: z
            .string()
            .trim()
            .min(3, "Product title must be at least 3 characters")
            .max(120, "Product title cannot exceed 120 characters")
            .optional(),
        shortDescription: z
            .string()
            .trim()
            .min(10, "Short description must be at least 10 characters")
            .max(240, "Short description cannot exceed 240 characters")
            .optional(),
        description: z
            .string()
            .trim()
            .min(30, "Description must be at least 30 characters")
            .max(6000, "Description cannot exceed 6000 characters")
            .optional(),
        price: z.coerce
            .number()
            .min(1, "Minimum product price is $1")
            .max(10000, "Maximum product price is $10,000")
            .optional(),
        discountPrice: z
            .preprocess(
                parseOptionalNullableNumber,
                z
                    .number()
                    .min(0, "Discount price cannot be negative")
                    .nullable()
                    .optional()
            )
            .optional(),
        category: objectIdSchema.optional(),
        thumbnail: z
            .string()
            .trim()
            .url("Product thumbnail must be a valid image URL")
            .optional(),
        previewImages: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().url("Each preview image must be a valid URL"))
                    .max(6, "You can add up to 6 preview images")
                    .optional()
            )
            .optional(),
        liveDemoUrl: z
            .union([
                z.string().trim().url("Live demo URL must be a valid URL"),
                z.literal(""),
            ])
            .optional(),
        tags: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().min(1).max(30))
                    .max(10, "You can add up to 10 tags")
                    .optional()
            )
            .optional(),
        features: z
            .preprocess(
                parseStringArray,
                z
                    .array(z.string().trim().min(2).max(160))
                    .max(15, "You can add up to 15 highlights/features")
                    .optional()
            )
            .optional(),
        version: z
            .string()
            .trim()
            .min(1, "Version cannot be empty")
            .max(20, "Version cannot exceed 20 characters")
            .optional(),
        licenseType: licenseEnum.optional(),
    })
    .superRefine((data, ctx) => {
        if (
            typeof data.price === "number" &&
            typeof data.discountPrice === "number" &&
            data.discountPrice >= data.price
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["discountPrice"],
                message: "Discount price must be lower than the regular price",
            });
        }
    });

const productIdParamsSchema = z.object({
    id: objectIdSchema,
});

const getSellerProductsQuerySchema = z.object({
    status: z.enum(["all", "pending", "approved", "rejected"]).default("all"),
    search: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const createProductValidation = {
    body: createProductBodySchema,
};

export const updateProductValidation = {
    params: productIdParamsSchema,
    body: updateProductBodySchema,
};

export const productIdValidation = {
    params: productIdParamsSchema,
};

export const getSellerProductsValidation = {
    query: getSellerProductsQuerySchema,
};

export type CreateProductInput = z.infer<typeof createProductBodySchema>;
export type UpdateProductInput = z.infer<typeof updateProductBodySchema>;
export type GetSellerProductsQuery = z.infer<
    typeof getSellerProductsQuerySchema
>;
