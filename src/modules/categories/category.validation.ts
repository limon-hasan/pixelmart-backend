import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const createCategoryBodySchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Category name must be at least 2 characters")
        .max(60, "Category name cannot exceed 60 characters"),
    slug: z
        .string()
        .trim()
        .toLowerCase()
        .regex(
            slugRegex,
            "Slug must contain only lowercase letters, numbers, and hyphens"
        )
        .optional(),
    description: z
        .string()
        .trim()
        .max(300, "Description cannot exceed 300 characters")
        .optional()
        .default(""),
    icon: z
        .string()
        .trim()
        .min(1, "Icon cannot be empty")
        .max(200, "Icon value is too long")
        .optional()
        .default("Layers"),
    isActive: z.boolean().optional().default(true),
    displayOrder: z.coerce
        .number()
        .int("Display order must be a whole number")
        .min(0, "Display order cannot be negative")
        .optional()
        .default(0),
});

const updateCategoryBodySchema = createCategoryBodySchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided to update the category",
    });

const categoryIdParamsSchema = z.object({
    id: objectIdSchema,
});

const getCategoriesQuerySchema = z.object({
    search: z.string().trim().max(60).optional(),
    includeInactive: z
        .enum(["true", "false"])
        .optional()
        .transform((val) => val === "true"),
});

// Route-এ validateRequest(...) এ সরাসরি পাস করার জন্য রেডি অবজেক্ট
export const createCategoryValidation = {
    body: createCategoryBodySchema,
};

export const updateCategoryValidation = {
    params: categoryIdParamsSchema,
    body: updateCategoryBodySchema,
};

export const categoryIdValidation = {
    params: categoryIdParamsSchema,
};

export const getCategoriesValidation = {
    query: getCategoriesQuerySchema,
};

// Service লেয়ারে স্ট্রিক্ট টাইপিংয়ের জন্য ইনফার করা টাইপ
export type CreateCategoryInput = z.infer<typeof createCategoryBodySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategoryBodySchema>;
export type GetCategoriesQuery = z.infer<typeof getCategoriesQuerySchema>;
