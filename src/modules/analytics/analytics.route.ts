import { Router } from "express";
import {
    verifyAdmin,
    verifySeller,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { AnalyticsController } from "./analytics.controller";
import { analyticsRangeValidation } from "./analytics.validation";

const router = Router();

// Buyer Dashboard KPI & Charts
router.get(
    "/buyer",
    verifyToken,
    validateRequest(analyticsRangeValidation),
    AnalyticsController.getBuyerAnalytics
);

// Seller Dashboard KPI & Revenue Charts
router.get(
    "/seller",
    verifyToken,
    verifySeller,
    validateRequest(analyticsRangeValidation),
    AnalyticsController.getSellerAnalytics
);

// Admin Platform-Wide Analytics & Pending Moderation Queues
router.get(
    "/admin",
    verifyToken,
    verifyAdmin,
    validateRequest(analyticsRangeValidation),
    AnalyticsController.getAdminAnalytics
);

export const analyticsRoutes = router;
