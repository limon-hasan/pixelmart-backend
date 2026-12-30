import { Router } from "express";
import {
    verifyAdmin,
    verifySeller,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { PaymentController } from "./payment.controller";
import {
    getPaymentsValidation,
    paymentIdValidation,
} from "./payment.validation";

const router = Router();

// Seller: Own Earnings & Transaction Logs (অবশ্যই /:id-এর আগে থাকতে হবে)
router.get(
    "/seller/me",
    verifyToken,
    verifySeller,
    validateRequest(getPaymentsValidation),
    PaymentController.getSellerPayments
);

// Admin: Platform-wide Payment Audit Logs
router.get(
    "/",
    verifyToken,
    verifyAdmin,
    validateRequest(getPaymentsValidation),
    PaymentController.getAdminPayments
);

router.get(
    "/:id",
    verifyToken,
    verifyAdmin,
    validateRequest(paymentIdValidation),
    PaymentController.getPaymentById
);

export const paymentRoutes = router;
