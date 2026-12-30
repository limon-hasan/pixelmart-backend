import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { AnalyticsService } from "./analytics.service";
import { AnalyticsRangeQuery } from "./analytics.validation";

const getBuyerAnalytics = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as AnalyticsRangeQuery;
    const analytics = await AnalyticsService.getBuyerAnalytics(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Buyer dashboard analytics retrieved successfully",
        data: analytics,
    });
});

const getSellerAnalytics = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as AnalyticsRangeQuery;
    const analytics = await AnalyticsService.getSellerAnalytics(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller dashboard analytics retrieved successfully",
        data: analytics,
    });
});

const getAdminAnalytics = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as AnalyticsRangeQuery;
    const analytics = await AnalyticsService.getAdminAnalytics(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Admin platform analytics retrieved successfully",
        data: analytics,
    });
});

export const AnalyticsController = {
    getBuyerAnalytics,
    getSellerAnalytics,
    getAdminAnalytics,
};
