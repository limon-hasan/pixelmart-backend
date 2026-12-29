import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const applySellerBodySchema = z.object({
    storeName: z
        .string()
        .trim()
        .min(3, "Store name must be at least 3 characters")
        .max(60, "Store name cannot exceed 60 characters"),
    storeDescription: z
        .string()
        .trim()
        .min(20, "Store description must be at least 20 characters")
        .max(600, "Store description cannot exceed 600 characters"),
    portfolioUrl: z
        .union([
            z.string().trim().url("Portfolio URL must be a valid URL"),
            z.literal(""),
        ])
        .optional()
        .default(""),
    expertise: z
        .string()
        .trim()
        .min(2, "Please mention your primary area of expertise")
        .max(120, "Expertise cannot exceed 120 characters"),
});

const getSellerApplicationsQuerySchema = z.object({
    status: z.enum(["pending", "approved", "rejected", "all"]).default("pending"),
    search: z.string().trim().max(80).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

const reviewSellerApplicationBodySchema = z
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
                    "Please provide a rejection reason of at least 5 characters when rejecting an application",
            });
        }
    });

const submitSellerVerificationBodySchema = z.object({
    portfolioProof: z
        .string()
        .trim()
        .url("Portfolio proof must be a valid URL (e.g. GitHub, Dribbble, Behance)"),
    note: z
        .string()
        .trim()
        .max(400, "Note cannot exceed 400 characters")
        .optional()
        .default(""),
});

const reviewSellerVerificationBodySchema = z.object({
    action: z.enum(["approve", "reject"]),
});

const userIdParamsSchema = z.object({
    userId: objectIdSchema,
});

const sellerIdParamsSchema = z.object({
    sellerId: objectIdSchema,
});

// Route-এ validateRequest(...) এ পাস করার জন্য রেডি অবজেক্ট
export const applySellerValidation = {
    body: applySellerBodySchema,
};

export const getSellerApplicationsValidation = {
    query: getSellerApplicationsQuerySchema,
};

export const reviewSellerApplicationValidation = {
    params: userIdParamsSchema,
    body: reviewSellerApplicationBodySchema,
};

export const submitSellerVerificationValidation = {
    body: submitSellerVerificationBodySchema,
};

export const reviewSellerVerificationValidation = {
    params: userIdParamsSchema,
    body: reviewSellerVerificationBodySchema,
};

export const sellerStoreParamsValidation = {
    params: sellerIdParamsSchema,
};

// Service লেয়ারের জন্য ইনফার করা টাইপ
export type ApplySellerInput = z.infer<typeof applySellerBodySchema>;
export type GetSellerApplicationsQuery = z.infer<
    typeof getSellerApplicationsQuerySchema
>;
export type ReviewSellerApplicationInput = z.infer<
    typeof reviewSellerApplicationBodySchema
>;
export type SubmitSellerVerificationInput = z.infer<
    typeof submitSellerVerificationBodySchema
>;
export type ReviewSellerVerificationInput = z.infer<
    typeof reviewSellerVerificationBodySchema
>;
