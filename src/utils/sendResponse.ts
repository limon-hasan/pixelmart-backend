import { Response } from "express";

export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface ApiResponsePayload<T> {
    statusCode: number;
    success?: boolean;
    message: string;
    meta?: PaginationMeta;
    data?: T | null;
}

export const sendResponse = <T>(
    res: Response,
    payload: ApiResponsePayload<T>
): Response => {
    const { statusCode, success = true, message, meta, data } = payload;

    return res.status(statusCode).json({
        success,
        statusCode,
        message,
        ...(meta ? { meta } : {}),
        data: data ?? null,
    });
};
