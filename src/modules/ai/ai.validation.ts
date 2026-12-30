import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const parseOptionalNumber = (val: unknown): unknown => {
    if (val === undefined || val === null || val === "") return undefined;
    return Number(val);
};

const recommendProductsBodySchema = z.object({
    query: z
        .string()
        .trim()
        .min(3, "Please describe what you are looking for (at least 3 characters)")
        .max(400, "Query cannot exceed 400 characters"),
    category: z.string().trim().max(80).optional(), // Category ObjectId অথবা slug
    maxBudget: z
        .preprocess(
            parseOptionalNumber,
            z.number().min(1, "Budget must be at least $1").max(10000).optional()
        )
        .optional(),
    limit: z.coerce.number().int().min(1).max(8).default(4),
});

const similarProductsParamsSchema = z.object({
    productId: objectIdSchema,
});

const similarProductsQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(6).default(4),
});

const generateListingBodySchema = z.object({
    title: z
        .string()
        .trim()
        .min(3, "Product title must be at least 3 characters")
        .max(120, "Product title cannot exceed 120 characters"),
    categoryName: z.string().trim().max(60).optional().default("Digital Asset"),
    rawNotes: z
        .string()
        .trim()
        .min(
            10,
            "Please provide a brief outline of your product (at least 10 characters)"
        )
        .max(1000, "Raw notes cannot exceed 1000 characters"),
    targetAudience: z
        .string()
        .trim()
        .max(120)
        .optional()
        .default("developers, designers, and indie makers"),
});

export const recommendProductsValidation = {
    body: recommendProductsBodySchema,
};

export const similarProductsValidation = {
    params: similarProductsParamsSchema,
    query: similarProductsQuerySchema,
};

export const generateListingValidation = {
    body: generateListingBodySchema,
};

export type RecommendProductsInput = z.infer<
    typeof recommendProductsBodySchema
>;
export type SimilarProductsQuery = z.infer<typeof similarProductsQuerySchema>;
export type GenerateListingInput = z.infer<typeof generateListingBodySchema>;
