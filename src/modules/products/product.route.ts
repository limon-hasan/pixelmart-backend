import { Router } from "express";
import {
    optionalAuth,
    verifyAdmin,
    verifySeller,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { uploadDigitalAsset } from "../../middlewares/upload.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { ProductController } from "./product.controller";
import {
    createProductValidation,
    getAdminProductsValidation,
    getPublicProductsValidation,
    getSellerProductsValidation,
    moderateProductValidation,
    productIdentifierValidation,
    productIdValidation,
    toggleFeaturedValidation,
    updateProductValidation,
} from "./product.validation";

const router = Router();

// 1. Public Marketplace Explore (Search, Filter, Sort, Pagination)
router.get(
    "/",
    validateRequest(getPublicProductsValidation),
    ProductController.getPublicProducts
);

// 2. Seller Dashboard Product Management (অবশ্যই /:identifier-এর আগে থাকতে হবে)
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

router.post(
    "/",
    verifyToken,
    verifySeller,
    uploadDigitalAsset.single("asset"),
    validateRequest(createProductValidation),
    ProductController.createProduct
);

// 3. Admin Product Moderation & Featured Control
router.get(
    "/admin/all",
    verifyToken,
    verifyAdmin,
    validateRequest(getAdminProductsValidation),
    ProductController.getAdminProducts
);

router.patch(
    "/admin/:id/moderate",
    verifyToken,
    verifyAdmin,
    validateRequest(moderateProductValidation),
    ProductController.moderateProduct
);

router.patch(
    "/admin/:id/featured",
    verifyToken,
    verifyAdmin,
    validateRequest(toggleFeaturedValidation),
    ProductController.toggleFeaturedProduct
);

// 4. Seller Update & Delete by Product ID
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

// 5. Public Product Details by ID or Slug (একদম শেষে থাকবে)
router.get(
    "/:identifier",
    optionalAuth,
    validateRequest(productIdentifierValidation),
    ProductController.getPublicProductDetails
);

export const productRoutes = router;
