import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const createCheckoutSessionBodySchema = z.object({
    productId: objectIdSchema,
});

const verifyCheckoutSessionBodySchema = z.object({
    sessionId: z
        .string()
        .trim()
        .min(10, "Valid Stripe checkout session ID is required")
        .max(200, "Invalid Stripe session ID"),
});

const orderIdParamsSchema = z.object({
    id: objectIdSchema,
});

const getOrdersQuerySchema = z.object({
    status: z
        .enum(["all", "pending", "paid", "failed", "expired", "refunded"])
        .default("paid"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const createCheckoutSessionValidation = {
    body: createCheckoutSessionBodySchema,
};

export const verifyCheckoutSessionValidation = {
    body: verifyCheckoutSessionBodySchema,
};

export const orderIdValidation = {
    params: orderIdParamsSchema,
};

export const getOrdersQueryValidation = {
    query: getOrdersQuerySchema,
};

export type CreateCheckoutSessionInput = z.infer<
    typeof createCheckoutSessionBodySchema
>;
export type VerifyCheckoutSessionInput = z.infer<
    typeof verifyCheckoutSessionBodySchema
>;
export type GetOrdersQuery = z.infer<typeof getOrdersQuerySchema>;
