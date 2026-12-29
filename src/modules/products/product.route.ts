import { Router } from "express";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware";
import { uploadDigitalAsset } from "../../middlewares/upload.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { ProductController } from "./product.controller";
import {
    createProductValidation,
    getSellerProductsValidation,
    productIdValidation,
    updateProductValidation,
} from "./product.validation";

const router = Router();

// Seller Dashboard Product Management Routes
// ⚠️ uploadDigitalAsset.single("asset") অবশ্যই validateRequest-এর আগে বসবে
router.post(
    "/",
    verifyToken,
    verifySeller,
    uploadDigitalAsset.single("asset"),
    validateRequest(createProductValidation),
    ProductController.createProduct
);

router.get(
    "/seller/me",
    verifyToken,
    verifySeller,
    validateRequest(getSellerProductsValidation),
    ProductController.getSellerProducts
);

router.get(
    "/seller/me/:id",
    verifyToken,
    verifySeller,
    validateRequest(productIdValidation),
    ProductController.getSellerProductById
);

router.patch(
    "/:id",
    verifyToken,
    verifySeller,
    uploadDigitalAsset.single("asset"),
    validateRequest(updateProductValidation),
    ProductController.updateSellerProduct
);

router.delete(
    "/:id",
    verifyToken,
    verifySeller,
    validateRequest(productIdValidation),
    ProductController.deleteSellerProduct
);

export const productRoutes = router;
