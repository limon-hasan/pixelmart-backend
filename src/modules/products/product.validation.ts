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

const parseOptionalNumber = (val: unknown): unknown => {
    if (val === undefined || val === null || val === "") return undefined;
    return Number(val);
};

const licenseEnum = z.enum(["standard", "extended", "commercial"]);

// ===================== Seller Create & Update =====================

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

const productIdentifierParamsSchema = z.object({
    identifier: z
        .string()
        .trim()
        .min(1, "Product ID or slug is required")
        .max(140, "Invalid product identifier"),
});

const getSellerProductsQuerySchema = z.object({
    status: z.enum(["all", "pending", "approved", "rejected"]).default("all"),
    search: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

// ===================== Public Explore & Filtering =====================

const getPublicProductsQuerySchema = z
    .object({
        search: z.string().trim().max(100).optional(),
        category: z.string().trim().max(80).optional(), // Category ObjectId অথবা slug দুটোই সাপোর্ট করবে
        sellerId: objectIdSchema.optional(),
        licenseType: licenseEnum.optional(),
        minPrice: z
            .preprocess(parseOptionalNumber, z.number().min(0).optional())
            .optional(),
        maxPrice: z
            .preprocess(parseOptionalNumber, z.number().min(0).optional())
            .optional(),
        minRating: z
            .preprocess(parseOptionalNumber, z.number().min(0).max(5).optional())
            .optional(),
        isFeatured: z
            .enum(["true", "false"])
            .optional()
            .transform((val) => (val === undefined ? undefined : val === "true")),
        sortBy: z
            .enum([
                "newest",
                "oldest",
                "price_asc",
                "price_desc",
                "popular",
                "top_rated",
            ])
            .default("newest"),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(12),
    })
    .superRefine((data, ctx) => {
        if (
            typeof data.minPrice === "number" &&
            typeof data.maxPrice === "number" &&
            data.minPrice > data.maxPrice
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["minPrice"],
                message: "Minimum price cannot be greater than maximum price",
            });
        }
    });

// ===================== Admin Moderation =====================

const getAdminProductsQuerySchema = z.object({
    status: z.enum(["all", "pending", "approved", "rejected"]).default("all"),
    search: z.string().trim().max(100).optional(),
    category: objectIdSchema.optional(),
    isFeatured: z
        .enum(["true", "false"])
        .optional()
        .transform((val) => (val === undefined ? undefined : val === "true")),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

const moderateProductBodySchema = z
    .object({
        action: z.enum(["approve", "reject"]),
        rejectionReason: z
            .string()
            .trim()
            .max(300, "Rejection reason cannot exceed 300 characters")
            .optional(),
    })
    .superRefine((data, ctx) => {
        if (
            data.action === "reject" &&
            (!data.rejectionReason || data.rejectionReason.length < 5)
        ) {
            ctx.addIssue({
                code: "custom",
                path: ["rejectionReason"],
                message:
                    "Please provide a rejection reason of at least 5 characters when rejecting a product",
            });
        }
    });

const toggleFeaturedBodySchema = z.object({
    isFeatured: z.boolean(),
});

// Route-এ validateRequest(...) এ পাস করার জন্য রেডি অবজেক্ট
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

export const productIdentifierValidation = {
    params: productIdentifierParamsSchema,
};

export const getSellerProductsValidation = {
    query: getSellerProductsQuerySchema,
};

export const getPublicProductsValidation = {
    query: getPublicProductsQuerySchema,
};

export const getAdminProductsValidation = {
    query: getAdminProductsQuerySchema,
};

export const moderateProductValidation = {
    params: productIdParamsSchema,
    body: moderateProductBodySchema,
};

export const toggleFeaturedValidation = {
    params: productIdParamsSchema,
    body: toggleFeaturedBodySchema,
};

// Service লেয়ারের জন্য ইনফার করা টাইপ
export type CreateProductInput = z.infer<typeof createProductBodySchema>;
export type UpdateProductInput = z.infer<typeof updateProductBodySchema>;
export type GetSellerProductsQuery = z.infer<
    typeof getSellerProductsQuerySchema
>;
export type GetPublicProductsQuery = z.infer<
    typeof getPublicProductsQuerySchema
>;
export type GetAdminProductsQuery = z.infer<typeof getAdminProductsQuerySchema>;
export type ModerateProductInput = z.infer<typeof moderateProductBodySchema>;
export type ToggleFeaturedInput = z.infer<typeof toggleFeaturedBodySchema>;
