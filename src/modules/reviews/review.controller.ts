import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { ReviewService } from "./review.service";
import {
    GetMyReviewsQuery,
    GetProductReviewsQuery,
} from "./review.validation";

const createReview = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const result = await ReviewService.createReview(req.user._id, req.body);

    return sendResponse(res, {
        statusCode: 201,
        message: "Review submitted successfully",
        data: result,
    });
});

const getProductReviews = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetProductReviewsQuery;
    const { reviews, summary, meta } = await ReviewService.getProductReviews(
        String(req.params.productId),
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Product reviews retrieved successfully",
        meta,
        data: {
            summary,
            reviews,
        },
    });
});

const getMyReviews = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as GetMyReviewsQuery;
    const { reviews, meta } = await ReviewService.getMyReviews(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Your reviews retrieved successfully",
        meta,
        data: reviews,
    });
});

const updateReview = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const result = await ReviewService.updateReview(
        req.user._id,
        String(req.params.id),
        req.body
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Review updated successfully",
        data: result,
    });
});

const replyToReview = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const updated = await ReviewService.replyToReview(
        req.user._id,
        String(req.params.id),
        req.body
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller reply added successfully",
        data: updated,
    });
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const result = await ReviewService.deleteReview(
        req.user,
        String(req.params.id)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Review deleted successfully",
        data: result,
    });
});

export const ReviewController = {
    createReview,
    getProductReviews,
    getMyReviews,
    updateReview,
    replyToReview,
    deleteReview,
};
