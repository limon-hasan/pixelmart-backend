import { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";

export class AppError extends Error {
    public readonly statusCode: number;
    public readonly isOperational: boolean;

    constructor(statusCode: number, message: string, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        Error.captureStackTrace(this, this.constructor);
    }
}

export const catchAsync = (fn: RequestHandler): RequestHandler => {
    return (req: Request, res: Response, next: NextFunction) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
    next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    let statusCode = err?.statusCode || 500;
    let message = err?.message || "Internal server error";
    let errors: Record<string, string[]> | undefined;

    if (err instanceof ZodError) {
        statusCode = 400;
        message = "Validation failed";
        errors = err.issues.reduce<Record<string, string[]>>((acc, issue) => {
            const path = issue.path.join(".") || "root";
            acc[path] = [...(acc[path] || []), issue.message];
            return acc;
        }, {});
    } else if (err?.code === 11000) {
        statusCode = 409;
        const field = Object.keys(err.keyValue || {})[0] || "field";
        message = `Duplicate value for ${field}. Please use another value.`;
    } else if (err?.name === "CastError") {
        statusCode = 400;
        message = `Invalid ${err.path}: ${err.value}`;
    } else if (err?.name === "ValidationError" && err.errors) {
        statusCode = 400;
        message = Object.values(err.errors)
            .map((val: unknown) => (val as { message?: string })?.message || "Validation error")
            .join(", ");
    }

    res.status(statusCode).json({
        success: false,
        message,
        ...(errors ? { errors } : {}),
        ...(env.NODE_ENV === "development" ? { stack: err?.stack } : {}),
    });
};
