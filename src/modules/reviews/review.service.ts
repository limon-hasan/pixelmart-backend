import { SortOrder, Types } from "mongoose";
import { AuthenticatedUser } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { Order } from "../orders/order.model";
import { Product } from "../products/product.model";
import { IReview, Review } from "./review.model";
import {
    CreateReviewInput,
    GetMyReviewsQuery,
    GetProductReviewsQuery,
    ReplyToReviewInput,
    UpdateReviewInput,
} from "./review.validation";

/**
 * MongoDB Aggregation দিয়ে প্রোডাক্টের averageRating ও totalReviews রিক্যালকুলেট করে
 * সরাসরি Product ডকুমেন্টে সিঙ্ক করে (Denormalized Read Optimization)
 */
const recalculateProductRating = async (
    productId: Types.ObjectId
): Promise<{ averageRating: number; totalReviews: number }> => {
    const [stats] = await Review.aggregate([
        { $match: { product: productId } },
        {
            $group: {
                _id: "$product",
                avgRating: { $avg: "$rating" },
                totalReviews: { $sum: 1 },
            },
        },
    ]);

    const averageRating = stats
        ? Math.round((stats.avgRating as number) * 10) / 10
        : 0;
    const totalReviews = stats ? (stats.totalReviews as number) : 0;

    await Product.findByIdAndUpdate(productId, {
        $set: { averageRating, totalReviews },
    });

    return { averageRating, totalReviews };
};

const createReview = async (
    buyerId: Types.ObjectId,
    payload: CreateReviewInput
) => {
    const productObjectId = new Types.ObjectId(payload.productId);

    const product = await Product.findById(productObjectId)
        .select("_id seller status")
        .lean();

    if (!product || product.status !== "approved") {
        throw new AppError(404, "Product not found or unavailable.");
    }

    if (product.seller.toString() === buyerId.toString()) {
        throw new AppError(403, "Sellers cannot review their own product.");
    }

    // Verified Buyer Guard: শুধুমাত্র পেইড অর্ডার থাকলেই রিভিউ দেওয়া যাবে
    const verifiedOrder = await Order.findOne({
        buyer: buyerId,
        product: productObjectId,
        paymentStatus: "paid",
    })
        .select("_id")
        .lean();

    if (!verifiedOrder) {
        throw new AppError(
            403,
            "Only verified buyers who have purchased this digital product can submit a review."
        );
    }

    const existingReview = await Review.findOne({
        product: productObjectId,
        buyer: buyerId,
    })
        .select("_id")
        .lean();

    if (existingReview) {
        throw new AppError(
            409,
            "You have already reviewed this product. You can update your existing review instead."
        );
    }

    const created = await Review.create({
        product: productObjectId,
        buyer: buyerId,
        order: verifiedOrder._id,
        rating: payload.rating,
        comment: payload.comment,
        isVerifiedPurchase: true,
    });

    const ratingStats = await recalculateProductRating(productObjectId);

    const populatedReview = await Review.findById(created._id)
        .populate("buyer", "name image")
        .lean();

    return {
        review: populatedReview,
        productRating: ratingStats,
    };
};

const getProductReviews = async (
    productId: string,
    query: GetProductReviewsQuery
): Promise<{
    reviews: unknown[];
    summary: {
        averageRating: number;
        totalReviews: number;
        breakdown: Record<number, number>;
    };
    meta: PaginationMeta;
}> => {
    const productObjectId = new Types.ObjectId(productId);
    const { rating, sortBy, page, limit } = query;

    const filter: Record<string, unknown> = { product: productObjectId };
    if (typeof rating === "number") {
        filter.rating = rating;
    }

    const sortMap: Record<
        GetProductReviewsQuery["sortBy"],
        Record<string, SortOrder>
    > = {
        newest: { createdAt: -1 },
        highest: { rating: -1, createdAt: -1 },
        lowest: { rating: 1, createdAt: -1 },
    };

    const skip = (page - 1) * limit;

    const [reviews, total, ratingDistribution] = await Promise.all([
        Review.find(filter)
            .populate("buyer", "name image")
            .sort(sortMap[sortBy])
            .skip(skip)
            .limit(limit)
            .lean(),
        Review.countDocuments(filter),
        Review.aggregate([
            { $match: { product: productObjectId } },
            {
                $group: {
                    _id: "$rating",
                    count: { $sum: 1 },
                },
            },
        ]),
    ]);

    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalReviews = 0;
    let weightedSum = 0;

    for (const row of ratingDistribution as Array<{ _id: number; count: number }>) {
        if (row._id >= 1 && row._id <= 5) {
            breakdown[row._id] = row.count;
            totalReviews += row.count;
            weightedSum += row._id * row.count;
        }
    }

    const averageRating =
        totalReviews > 0 ? Math.round((weightedSum / totalReviews) * 10) / 10 : 0;

    return {
        reviews,
        summary: {
            averageRating,
            totalReviews,
            breakdown,
        },
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getMyReviews = async (
    buyerId: Types.ObjectId,
    query: GetMyReviewsQuery
): Promise<{ reviews: unknown[]; meta: PaginationMeta }> => {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
        Review.find({ buyer: buyerId })
            .populate("product", "title slug thumbnail price averageRating")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Review.countDocuments({ buyer: buyerId }),
    ]);

    return {
        reviews,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const updateReview = async (
    buyerId: Types.ObjectId,
    reviewId: string,
    payload: UpdateReviewInput
) => {
    const review = (await Review.findById(reviewId)) as IReview | null;

    if (!review) {
        throw new AppError(404, "Review not found.");
    }

    if (review.buyer.toString() !== buyerId.toString()) {
        throw new AppError(403, "You can only edit your own review.");
    }

    if (payload.rating !== undefined) {
        review.rating = payload.rating;
    }
    if (payload.comment !== undefined) {
        review.comment = payload.comment;
    }

    await review.save();
    const ratingStats = await recalculateProductRating(review.product);

    const populated = await Review.findById(review._id)
        .populate("buyer", "name image")
        .lean();

    return {
        review: populated,
        productRating: ratingStats,
    };
};

const replyToReview = async (
    sellerId: Types.ObjectId,
    reviewId: string,
    payload: ReplyToReviewInput
) => {
    const review = (await Review.findById(reviewId)) as IReview | null;

    if (!review) {
        throw new AppError(404, "Review not found.");
    }

    const product = await Product.findById(review.product)
        .select("seller")
        .lean();

    if (!product || product.seller.toString() !== sellerId.toString()) {
        throw new AppError(
            403,
            "Only the seller of this product can reply to its reviews."
        );
    }

    review.sellerReply = {
        comment: payload.comment,
        repliedAt: new Date(),
    };

    await review.save();

    return Review.findById(review._id).populate("buyer", "name image").lean();
};

const deleteReview = async (viewer: AuthenticatedUser, reviewId: string) => {
    const review = (await Review.findById(reviewId)) as IReview | null;

    if (!review) {
        throw new AppError(404, "Review not found.");
    }

    const isAuthor = review.buyer.toString() === viewer.id;
    const isAdmin = viewer.role === "admin";

    if (!isAuthor && !isAdmin) {
        throw new AppError(403, "You do not have permission to delete this review.");
    }

    const productId = review.product;
    await Review.findByIdAndDelete(reviewId);
    const ratingStats = await recalculateProductRating(productId);

    return {
        id: reviewId,
        productRating: ratingStats,
    };
};

export const ReviewService = {
    createReview,
    getProductReviews,
    getMyReviews,
    updateReview,
    replyToReview,
    deleteReview,
};
