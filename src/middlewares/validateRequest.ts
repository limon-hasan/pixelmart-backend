import { NextFunction, Request, Response } from "express";
import { z, ZodType } from "zod";

export interface ValidationSchemas {
    body?: ZodType;
    query?: ZodType;
    params?: ZodType;
}

// সব মডিউলের MongoDB ObjectId ভ্যালিডেশনের জন্য রিউজেবল স্কিমা
export const objectIdSchema = z
    .string()
    .regex(/^[a-fA-F0-9]{24}$/, "Invalid resource ID format");

/**
 * Industry-standard Zod validation middleware (Zod v4 compatible)
 * রিকোয়েস্টের body, query এবং params ভ্যালিডেট ও স্যানিটাইজ করে;
 * কোনো এরর হলে সরাসরি globalErrorHandler-এ পাঠিয়ে দেয়
 */
export const validateRequest = (schemas: ValidationSchemas) => {
    return async (req: Request, _res: Response, next: NextFunction) => {
        try {
            if (schemas.body) {
                req.body = await schemas.body.parseAsync(req.body);
            }

            if (schemas.query) {
                const parsedQuery = await schemas.query.parseAsync(req.query);
                Object.defineProperty(req, "query", {
                    value: parsedQuery,
                    writable: true,
                    enumerable: true,
                    configurable: true,
                });
            }

            if (schemas.params) {
                const parsedParams = await schemas.params.parseAsync(req.params);
                req.params = parsedParams as Request["params"];
            }

            next();
        } catch (error) {
            next(error);
        }
    };
};
