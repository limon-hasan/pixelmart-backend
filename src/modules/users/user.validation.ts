import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const updateMyProfileBodySchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Name must be at least 2 characters")
            .max(80, "Name cannot exceed 80 characters")
            .optional(),
        image: z
            .union([
                z.string().trim().url("Profile image must be a valid URL"),
                z.literal(""),
            ])
            .optional(),
        phone: z
            .string()
            .trim()
            .max(25, "Phone number cannot exceed 25 characters")
            .optional(),
        bio: z
            .string()
            .trim()
            .max(500, "Bio cannot exceed 500 characters")
            .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one profile field must be provided for update",
    });

const toggleWishlistParamsSchema = z.object({
    productId: objectIdSchema,
});

const userIdParamsSchema = z.object({
    id: objectIdSchema,
});

const getAllUsersQuerySchema = z.object({
    search: z.string().trim().max(80).optional(),
    role: z.enum(["buyer", "seller", "admin"]).optional(),
    status: z.enum(["active", "blocked"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    sortBy: z
        .enum(["createdAt", "name", "email", "role", "status"])
        .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

const updateUserRoleBodySchema = z.object({
    role: z.enum(["buyer", "seller", "admin"]),
});

const updateUserStatusBodySchema = z.object({
    status: z.enum(["active", "blocked"]),
});

// Route-এ validateRequest(...) এ পাস করার জন্য রেডি অবজেক্ট
export const updateMyProfileValidation = {
    body: updateMyProfileBodySchema,
};

export const toggleWishlistValidation = {
    params: toggleWishlistParamsSchema,
};

export const userIdValidation = {
    params: userIdParamsSchema,
};

export const getAllUsersValidation = {
    query: getAllUsersQuerySchema,
};

export const updateUserRoleValidation = {
    params: userIdParamsSchema,
    body: updateUserRoleBodySchema,
};

export const updateUserStatusValidation = {
    params: userIdParamsSchema,
    body: updateUserStatusBodySchema,
};

// Service লেয়ারের জন্য ইনফার করা টাইপ
export type UpdateMyProfileInput = z.infer<typeof updateMyProfileBodySchema>;
export type GetAllUsersQuery = z.infer<typeof getAllUsersQuerySchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleBodySchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusBodySchema>;
