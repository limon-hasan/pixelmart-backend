import { z } from "zod";
import { objectIdSchema } from "../../middlewares/validateRequest";

const optionalDateString = z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
        message: "Invalid date format. Use ISO format (e.g. 2026-12-30)",
    })
    .optional();

const getPaymentsQuerySchema = z.object({
    status: z.enum(["all", "succeeded", "failed", "refunded"]).default("all"),
    search: z.string().trim().max(100).optional(),
    fromDate: optionalDateString,
    toDate: optionalDateString,
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
});

const paymentIdParamsSchema = z.object({
    id: objectIdSchema,
});

export const getPaymentsValidation = {
    query: getPaymentsQuerySchema,
};

export const paymentIdValidation = {
    params: paymentIdParamsSchema,
};

export type GetPaymentsQuery = z.infer<typeof getPaymentsQuerySchema>;
