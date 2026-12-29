import { Router } from "express";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.middleware";
import { validateRequest } from "../../middlewares/validateRequest";
import { UserController } from "./user.controller";
import {
    getAllUsersValidation,
    toggleWishlistValidation,
    updateMyProfileValidation,
    updateUserRoleValidation,
    updateUserStatusValidation,
    userIdValidation,
} from "./user.validation";

const router = Router();

// Authenticated User Self-Service Routes (অবশ্যই /:id রাউটের আগে থাকতে হবে)
router.get("/me", verifyToken, UserController.getMyProfile);

router.patch(
    "/me",
    verifyToken,
    validateRequest(updateMyProfileValidation),
    UserController.updateMyProfile
);

router.get("/me/wishlist", verifyToken, UserController.getMyWishlist);

router.post(
    "/me/wishlist/:productId",
    verifyToken,
    validateRequest(toggleWishlistValidation),
    UserController.toggleWishlist
);

// Admin User Management Routes
router.get(
    "/",
    verifyToken,
    verifyAdmin,
    validateRequest(getAllUsersValidation),
    UserController.getAllUsers
);

router.get(
    "/:id",
    verifyToken,
    verifyAdmin,
    validateRequest(userIdValidation),
    UserController.getUserById
);

router.patch(
    "/:id/role",
    verifyToken,
    verifyAdmin,
    validateRequest(updateUserRoleValidation),
    UserController.updateUserRole
);

router.patch(
    "/:id/status",
    verifyToken,
    verifyAdmin,
    validateRequest(updateUserStatusValidation),
    UserController.updateUserStatus
);

export const userRoutes = router;
