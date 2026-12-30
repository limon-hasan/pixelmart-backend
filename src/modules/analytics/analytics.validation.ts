import { z } from "zod";

const analyticsRangeQuerySchema = z.object({
    months: z.coerce
        .number()
        .int("Months must be a whole number")
        .min(1, "Minimum range is 1 month")
        .max(12, "Maximum range is 12 months")
        .default(6),
});

export const analyticsRangeValidation = {
    query: analyticsRangeQuerySchema,
};

export type AnalyticsRangeQuery = z.infer<typeof analyticsRangeQuerySchema>;
