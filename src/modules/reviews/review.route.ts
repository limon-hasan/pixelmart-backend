import { Router } from "express";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { ReviewController } from "./review.controller";
import {
    createReviewValidation,
    getMyReviewsValidation,
    getProductReviewsValidation,
    replyToReviewValidation,
    reviewIdValidation,
    updateReviewValidation,
} from "./review.validation";

const router = Router();

// Public: Product reviews with rating breakdown
router.get(
    "/product/:productId",
    validateRequest(getProductReviewsValidation),
    ReviewController.getProductReviews
);

// Buyer: Own submitted reviews
router.get(
    "/me",
    verifyToken,
    validateRequest(getMyReviewsValidation),
    ReviewController.getMyReviews
);

// Verified Buyer: Create, Edit, Delete
router.post(
    "/",
    verifyToken,
    validateRequest(createReviewValidation),
    ReviewController.createReview
);

router.patch(
    "/:id",
    verifyToken,
    validateRequest(updateReviewValidation),
    ReviewController.updateReview
);

// Seller: Reply to a review on own product
router.patch(
    "/:id/reply",
    verifyToken,
    verifySeller,
    validateRequest(replyToReviewValidation),
    ReviewController.replyToReview
);

// Author or Admin: Delete review
router.delete(
    "/:id",
    verifyToken,
    validateRequest(reviewIdValidation),
    ReviewController.deleteReview
);

export const reviewRoutes = router;
