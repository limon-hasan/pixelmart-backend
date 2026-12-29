import { Router } from "express";
import {
    verifyAdmin,
    verifyBuyer,
    verifySeller,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { SellerController } from "./seller.controller";
import {
    applySellerValidation,
    getSellerApplicationsValidation,
    reviewSellerApplicationValidation,
    reviewSellerVerificationValidation,
    sellerStoreParamsValidation,
    submitSellerVerificationValidation,
} from "./seller.validation";

const router = Router();

// Buyer: Become a Seller & Self Status
router.post(
    "/apply",
    verifyToken,
    verifyBuyer,
    validateRequest(applySellerValidation),
    SellerController.applyToBecomeSeller
);

router.get("/application/me", verifyToken, SellerController.getMySellerStatus);

// Seller: Request Verified Creator Badge
router.post(
    "/verification",
    verifyToken,
    verifySeller,
    validateRequest(submitSellerVerificationValidation),
    SellerController.submitSellerVerification
);

// Admin: Manage Seller Applications
router.get(
    "/applications",
    verifyToken,
    verifyAdmin,
    validateRequest(getSellerApplicationsValidation),
    SellerController.getSellerApplications
);

router.patch(
    "/applications/:userId",
    verifyToken,
    verifyAdmin,
    validateRequest(reviewSellerApplicationValidation),
    SellerController.reviewSellerApplication
);

// Admin: Manage Seller Verification Badge Requests
router.get(
    "/verifications",
    verifyToken,
    verifyAdmin,
    validateRequest(getSellerApplicationsValidation),
    SellerController.getSellerVerificationRequests
);

router.patch(
    "/verifications/:userId",
    verifyToken,
    verifyAdmin,
    validateRequest(reviewSellerVerificationValidation),
    SellerController.reviewSellerVerification
);

// Public: Seller Storefront Profile (অবশ্যই স্ট্যাটিক রাউটগুলোর শেষে থাকবে)
router.get(
    "/:sellerId/store",
    validateRequest(sellerStoreParamsValidation),
    SellerController.getPublicSellerStore
);

export const sellerRoutes = router;
