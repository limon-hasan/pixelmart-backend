import { PipelineStage, SortOrder, Types } from "mongoose";
import { nativeDb } from "../../config/db";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { IUser, User } from "./user.model";
import {
    GetAllUsersQuery,
    UpdateMyProfileInput,
    UpdateUserRoleInput,
    UpdateUserStatusInput,
} from "./user.validation";

const escapeRegex = (text: string): string => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const getMyProfile = async (userId: Types.ObjectId) => {
    const user = await User.findById(userId).lean();

    if (!user) {
        throw new AppError(404, "User profile not found.");
    }

    return user;
};

const updateMyProfile = async (
    userId: Types.ObjectId,
    payload: UpdateMyProfileInput
): Promise<IUser> => {
    const updatedUser = await User.findByIdAndUpdate(
        userId,
        { $set: payload },
        { new: true, runValidators: true }
    );

    if (!updatedUser) {
        throw new AppError(404, "User profile not found.");
    }

    return updatedUser;
};

const getMyWishlist = async (userId: Types.ObjectId) => {
    // Aggregation $lookup ব্যবহার করায় Product মডেল রেজিস্ট্রেশনের ওপর সরাসরি নির্ভরতা নেই
    const pipeline: PipelineStage[] = [
        { $match: { _id: userId } },
        {
            $lookup: {
                from: "products",
                let: { wishlistIds: { $ifNull: ["$wishlist", []] } },
                pipeline: [
                    {
                        $match: {
                            $expr: { $in: ["$_id", "$$wishlistIds"] },
                            status: "approved",
                        },
                    },
                    {
                        $project: {
                            title: 1,
                            slug: 1,
                            price: 1,
                            thumbnail: 1,
                            averageRating: 1,
                            totalSales: 1,
                            category: 1,
                            seller: 1,
                            createdAt: 1,
                        },
                    },
                ],
                as: "wishlistItems",
            },
        },
        {
            $project: {
                _id: 0,
                wishlistItems: 1,
            },
        },
    ];

    const [result] = await User.aggregate(pipeline);
    return result?.wishlistItems ?? [];
};

const toggleWishlist = async (userId: Types.ObjectId, productId: string) => {
    const productObjectId = new Types.ObjectId(productId);

    // প্রোডাক্টটি আছে এবং approved কি না তা চেক করা
    const productExists = await nativeDb.collection("products").findOne(
        { _id: productObjectId, status: "approved" },
        { projection: { _id: 1 } }
    );

    if (!productExists) {
        throw new AppError(404, "Product not found or unavailable.");
    }

    const user = await User.findById(userId).select("wishlist").lean();
    if (!user) {
        throw new AppError(404, "User not found.");
    }

    const alreadyWishlisted = (user.wishlist || []).some(
        (id: Types.ObjectId) => id.toString() === productId
    );

    const updateOperator = alreadyWishlisted
        ? { $pull: { wishlist: productObjectId } }
        : { $addToSet: { wishlist: productObjectId } };

    const updated = await User.findByIdAndUpdate(userId, updateOperator, {
        new: true,
        select: "wishlist",
    }).lean();

    return {
        productId,
        wishlisted: !alreadyWishlisted,
        wishlistCount: updated?.wishlist?.length ?? 0,
    };
};

// ===================== Admin User Management =====================

const getAllUsers = async (
    query: GetAllUsersQuery
): Promise<{ users: unknown[]; meta: PaginationMeta }> => {
    const { search, role, status, page, limit, sortBy, sortOrder } = query;

    const filter: Record<string, unknown> = {};

    if (role) {
        filter.role = role;
    }

    if (status) {
        filter.status = status;
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ name: safeRegex }, { email: safeRegex }];
    }

    const skip = (page - 1) * limit;
    const sortDirection: SortOrder = sortOrder === "asc" ? 1 : -1;

    const [users, total] = await Promise.all([
        User.find(filter)
            .sort({ [sortBy]: sortDirection })
            .skip(skip)
            .limit(limit)
            .lean(),
        User.countDocuments(filter),
    ]);

    return {
        users,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getUserById = async (id: string) => {
    const user = await User.findById(id).lean();

    if (!user) {
        throw new AppError(404, "User not found.");
    }

    return user;
};

const updateUserRole = async (
    targetUserId: string,
    payload: UpdateUserRoleInput,
    adminId: Types.ObjectId
): Promise<IUser> => {
    if (targetUserId === adminId.toString()) {
        throw new AppError(400, "You cannot change your own role.");
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
        throw new AppError(404, "User not found.");
    }

    targetUser.role = payload.role;
    await targetUser.save();

    return targetUser;
};

const updateUserStatus = async (
    targetUserId: string,
    payload: UpdateUserStatusInput,
    adminId: Types.ObjectId
): Promise<IUser> => {
    if (targetUserId === adminId.toString()) {
        throw new AppError(400, "You cannot change your own account status.");
    }

    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
        throw new AppError(404, "User not found.");
    }

    if (targetUser.role === "admin" && payload.status === "blocked") {
        throw new AppError(403, "Cannot block an administrator account.");
    }

    targetUser.status = payload.status;
    await targetUser.save();

    // ইউজার ব্লক হলে Better Auth-এর সব অ্যাক্টিভ সেশন তাৎক্ষণিকভাবে বাতিল (revoke) করে দেওয়া
    if (payload.status === "blocked") {
        await nativeDb.collection("session").deleteMany({
            userId: { $in: [targetUser._id, targetUser._id.toString()] },
        });
    }

    return targetUser;
};

export const UserService = {
    getMyProfile,
    updateMyProfile,
    getMyWishlist,
    toggleWishlist,
    getAllUsers,
    getUserById,
    updateUserRole,
    updateUserStatus,
};
