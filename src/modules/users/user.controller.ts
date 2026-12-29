import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { UserService } from "./user.service";
import { GetAllUsersQuery } from "./user.validation";

const getMyProfile = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const profile = await UserService.getMyProfile(req.user._id);

    return sendResponse(res, {
        statusCode: 200,
        message: "Profile retrieved successfully",
        data: profile,
    });
});

const updateMyProfile = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const updated = await UserService.updateMyProfile(req.user._id, req.body);

    return sendResponse(res, {
        statusCode: 200,
        message: "Profile updated successfully",
        data: updated,
    });
});

const getMyWishlist = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const wishlist = await UserService.getMyWishlist(req.user._id);

    return sendResponse(res, {
        statusCode: 200,
        message: "Wishlist retrieved successfully",
        data: wishlist,
    });
});

const toggleWishlist = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const result = await UserService.toggleWishlist(
        req.user._id,
        String(req.params.productId)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: result.wishlisted
            ? "Product added to wishlist"
            : "Product removed from wishlist",
        data: result,
    });
});

const getAllUsers = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetAllUsersQuery;
    const { users, meta } = await UserService.getAllUsers(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Users retrieved successfully",
        meta,
        data: users,
    });
});

const getUserById = catchAsync(async (req: Request, res: Response) => {
    const user = await UserService.getUserById(String(req.params.id));

    return sendResponse(res, {
        statusCode: 200,
        message: "User retrieved successfully",
        data: user,
    });
});

const updateUserRole = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const updated = await UserService.updateUserRole(
        String(req.params.id),
        req.body,
        req.user._id
    );

    return sendResponse(res, {
        statusCode: 200,
        message: `User role updated to ${updated.role} successfully`,
        data: updated,
    });
});

const updateUserStatus = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const updated = await UserService.updateUserStatus(
        String(req.params.id),
        req.body,
        req.user._id
    );

    return sendResponse(res, {
        statusCode: 200,
        message: `User account ${updated.status === "blocked" ? "blocked" : "unblocked"} successfully`,
        data: updated,
    });
});

export const UserController = {
    getMyProfile,
    updateMyProfile,
    getMyWishlist,
    toggleWishlist,
    getAllUsers,
    getUserById,
    updateUserRole,
    updateUserStatus,
};
