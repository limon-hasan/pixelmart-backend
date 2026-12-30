import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const parseOptionalInt = (val: unknown): unknown => {
    if (val === undefined || val === null || val === "") return undefined;
    return Number(val);
};

const createReviewBodySchema = z.object({
    productId: objectIdSchema,
    rating: z.coerce
        .number()
        .int("Rating must be a whole number between 1 and 5")
        .min(1, "Minimum rating is 1")
        .max(5, "Maximum rating is 5"),
    comment: z
        .string()
        .trim()
        .min(5, "Review comment must be at least 5 characters")
        .max(1000, "Review comment cannot exceed 1000 characters"),
});

const updateReviewBodySchema = z
    .object({
        rating: z.coerce
            .number()
            .int("Rating must be a whole number between 1 and 5")
            .min(1, "Minimum rating is 1")
            .max(5, "Maximum rating is 5")
            .optional(),
        comment: z
            .string()
            .trim()
            .min(5, "Review comment must be at least 5 characters")
            .max(1000, "Review comment cannot exceed 1000 characters")
            .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "Provide at least rating or comment to update your review",
    });

const replyToReviewBodySchema = z.object({
    comment: z
        .string()
        .trim()
        .min(2, "Reply must be at least 2 characters")
        .max(600, "Reply cannot exceed 600 characters"),
});

const productIdParamsSchema = z.object({
    productId: objectIdSchema,
});

const reviewIdParamsSchema = z.object({
    id: objectIdSchema,
});

const getProductReviewsQuerySchema = z.object({
    rating: z
        .preprocess(
            parseOptionalInt,
            z.number().int().min(1).max(5).optional()
        )
        .optional(),
    sortBy: z.enum(["newest", "highest", "lowest"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
});

const getMyReviewsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const createReviewValidation = {
    body: createReviewBodySchema,
};

export const updateReviewValidation = {
    params: reviewIdParamsSchema,
    body: updateReviewBodySchema,
};

export const replyToReviewValidation = {
    params: reviewIdParamsSchema,
    body: replyToReviewBodySchema,
};

export const reviewIdValidation = {
    params: reviewIdParamsSchema,
};

export const getProductReviewsValidation = {
    params: productIdParamsSchema,
    query: getProductReviewsQuerySchema,
};

export const getMyReviewsValidation = {
    query: getMyReviewsQuerySchema,
};

export type CreateReviewInput = z.infer<typeof createReviewBodySchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewBodySchema>;
export type ReplyToReviewInput = z.infer<typeof replyToReviewBodySchema>;
export type GetProductReviewsQuery = z.infer<
    typeof getProductReviewsQuerySchema
>;
export type GetMyReviewsQuery = z.infer<typeof getMyReviewsQuerySchema>;
