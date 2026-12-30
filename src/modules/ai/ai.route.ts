import { Router } from "express";
import { verifySeller, verifyToken } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { AiController } from "./ai.controller";
import {
    generateListingValidation,
    recommendProductsValidation,
    similarProductsValidation,
} from "./ai.validation";

const router = Router();

// Public: Natural-Language AI Shopping Assistant
router.post(
    "/recommend",
    validateRequest(recommendProductsValidation),
    AiController.recommendProducts
);

// Public: Product Details Page Similar / Complementary AI Picks
router.get(
    "/similar/:productId",
    validateRequest(similarProductsValidation),
    AiController.getSimilarProducts
);

// Seller Only: AI Listing Description, Features & SEO Tags Copilot
router.post(
    "/generate-listing",
    verifyToken,
    verifySeller,
    validateRequest(generateListingValidation),
    AiController.generateListingCopy
);

export const aiRoutes = router;
