import { Router } from "express";
import {
    optionalAuth,
    verifyAdmin,
    verifyToken,
} from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { CategoryController } from "./category.controller";
import {
    categoryIdValidation,
    createCategoryValidation,
    getCategoriesValidation,
    updateCategoryValidation,
} from "./category.validation";

const router = Router();

// Public routes (optionalAuth থাকায় Admin টোকেন দিলে inactive ক্যাটাগরিও দেখতে পারবে)
router.get(
    "/",
    optionalAuth,
    validateRequest(getCategoriesValidation),
    CategoryController.getAllCategories
);

router.get(
    "/:id",
    validateRequest(categoryIdValidation),
    CategoryController.getCategoryById
);

// Admin-only routes
router.post(
    "/",
    verifyToken,
    verifyAdmin,
    validateRequest(createCategoryValidation),
    CategoryController.createCategory
);

router.patch(
    "/:id",
    verifyToken,
    verifyAdmin,
    validateRequest(updateCategoryValidation),
    CategoryController.updateCategory
);

router.delete(
    "/:id",
    verifyToken,
    verifyAdmin,
    validateRequest(categoryIdValidation),
    CategoryController.deleteCategory
);

export const categoryRoutes = router;
