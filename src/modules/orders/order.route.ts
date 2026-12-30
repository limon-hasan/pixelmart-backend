import { Router } from "express";
import {
    verifyAdmin,
    verifySeller,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { OrderController } from "./order.controller";
import {
    createCheckoutSessionValidation,
    getOrdersQueryValidation,
    orderIdValidation,
    verifyCheckoutSessionValidation,
} from "./order.validation";

const router = Router();

// 1. Stripe Checkout & Verification
router.post(
    "/checkout-session",
    verifyToken,
    validateRequest(createCheckoutSessionValidation),
    OrderController.createCheckoutSession
);

router.post(
    "/verify-session",
    verifyToken,
    validateRequest(verifyCheckoutSessionValidation),
    OrderController.verifyCheckoutSession
);

// 2. Role-Scoped Order Lists (অবশ্যই /:id-এর আগে থাকতে হবে)
router.get(
    "/my-orders",
    verifyToken,
    validateRequest(getOrdersQueryValidation),
    OrderController.getBuyerOrders
);

router.get(
    "/seller/me",
    verifyToken,
    verifySeller,
    validateRequest(getOrdersQueryValidation),
    OrderController.getSellerOrders
);

router.get(
    "/admin/all",
    verifyToken,
    verifyAdmin,
    validateRequest(getOrdersQueryValidation),
    OrderController.getAdminOrders
);

// 3. Verified Buyer Secure 5-Minute Signed Download URL
router.get(
    "/:id/download",
    verifyToken,
    validateRequest(orderIdValidation),
    OrderController.generateOrderDownloadUrl
);

// 4. Single Order Invoice/Details (Buyer, Seller, or Admin)
router.get(
    "/:id",
    verifyToken,
    validateRequest(orderIdValidation),
    OrderController.getOrderById
);

export const orderRoutes = router;
