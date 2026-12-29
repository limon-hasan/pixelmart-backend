import { PipelineStage, Types } from "mongoose";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { IUser, User } from "../users/user.model";
import {
    ApplySellerInput,
    GetSellerApplicationsQuery,
    ReviewSellerApplicationInput,
    ReviewSellerVerificationInput,
    SubmitSellerVerificationInput,
} from "./seller.validation";

const escapeRegex = (text: string): string => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

// ===================== Buyer: Become a Seller =====================

const applyToBecomeSeller = async (
    userId: Types.ObjectId,
    payload: ApplySellerInput
): Promise<IUser> => {
    const user = await User.findById(userId);
    if (!user) {
        throw new AppError(404, "User account not found.");
    }

    if (user.role !== "buyer") {
        throw new AppError(
            400,
            "Only buyer accounts can submit a seller application."
        );
    }

    const currentStatus = user.sellerApplication?.status ?? "none";

    if (currentStatus === "pending") {
        throw new AppError(
            409,
            "You already have a pending seller application under review."
        );
    }

    if (currentStatus === "approved") {
        throw new AppError(400, "Your seller application has already been approved.");
    }

    // ডুপ্লিকেট স্টোর নাম আটকে দেওয়া (Case-insensitive)
    const existingStore = await User.findOne({
        _id: { $ne: user._id },
        "sellerApplication.storeName": {
            $regex: `^${escapeRegex(payload.storeName)}$`,
            $options: "i",
        },
        "sellerApplication.status": { $in: ["pending", "approved"] },
    })
        .select("_id")
        .lean();

    if (existingStore) {
        throw new AppError(
            409,
            "This store name is already taken. Please choose another name."
        );
    }

    user.sellerApplication = {
        storeName: payload.storeName,
        storeDescription: payload.storeDescription,
        portfolioUrl: payload.portfolioUrl || "",
        expertise: payload.expertise,
        status: "pending",
        rejectionReason: "",
        appliedAt: new Date(),
        reviewedAt: undefined,
    };

    await user.save();
    return user;
};

const getMySellerStatus = async (userId: Types.ObjectId) => {
    const user = await User.findById(userId)
        .select("name email role status sellerApplication sellerVerification")
        .lean();

    if (!user) {
        throw new AppError(404, "User account not found.");
    }

    return user;
};

// ===================== Admin: Review Seller Applications =====================

const getSellerApplications = async (
    query: GetSellerApplicationsQuery
): Promise<{ applications: unknown[]; meta: PaginationMeta }> => {
    const { status, search, page, limit } = query;

    const filter: Record<string, unknown> =
        status === "all"
            ? { "sellerApplication.status": { $in: ["pending", "approved", "rejected"] } }
            : { "sellerApplication.status": status };

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [
            { name: safeRegex },
            { email: safeRegex },
            { "sellerApplication.storeName": safeRegex },
            { "sellerApplication.expertise": safeRegex },
        ];
    }

    const skip = (page - 1) * limit;

    const [applications, total] = await Promise.all([
        User.find(filter)
            .select("name email image role status sellerApplication createdAt")
            .sort({ "sellerApplication.appliedAt": -1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        User.countDocuments(filter),
    ]);

    return {
        applications,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const reviewSellerApplication = async (
    targetUserId: string,
    payload: ReviewSellerApplicationInput
): Promise<IUser> => {
    const user = await User.findById(targetUserId);
    if (!user) {
        throw new AppError(404, "Applicant user not found.");
    }

    if (user.status === "blocked") {
        throw new AppError(
            400,
            "Cannot review seller application for a blocked account."
        );
    }

    if (user.sellerApplication?.status !== "pending") {
        throw new AppError(
            400,
            `This user does not have a pending seller application (current status: ${user.sellerApplication?.status ?? "none"}).`
        );
    }

    if (payload.action === "approve") {
        user.role = "seller";
        user.sellerApplication.status = "approved";
        user.sellerApplication.rejectionReason = "";
        user.sellerApplication.reviewedAt = new Date();
    } else {
        user.sellerApplication.status = "rejected";
        user.sellerApplication.rejectionReason = payload.rejectionReason || "";
        user.sellerApplication.reviewedAt = new Date();
    }

    await user.save();
    return user;
};

// ===================== Seller Verification Badge =====================

const submitSellerVerification = async (
    sellerId: Types.ObjectId,
    payload: SubmitSellerVerificationInput
): Promise<IUser> => {
    const seller = await User.findById(sellerId);
    if (!seller) {
        throw new AppError(404, "Seller account not found.");
    }

    if (seller.role !== "seller") {
        throw new AppError(403, "Only seller accounts can request verification.");
    }

    const currentStatus = seller.sellerVerification?.status ?? "none";

    if (currentStatus === "pending") {
        throw new AppError(
            409,
            "Your verification request is already pending admin review."
        );
    }

    if (currentStatus === "approved") {
        throw new AppError(400, "Your seller account is already verified.");
    }

    seller.sellerVerification = {
        status: "pending",
        portfolioProof: payload.portfolioProof,
        note: payload.note || "",
        submittedAt: new Date(),
        reviewedAt: undefined,
    };

    await seller.save();
    return seller;
};

const getSellerVerificationRequests = async (
    query: GetSellerApplicationsQuery
): Promise<{ requests: unknown[]; meta: PaginationMeta }> => {
    const { status, search, page, limit } = query;

    const filter: Record<string, unknown> =
        status === "all"
            ? { "sellerVerification.status": { $in: ["pending", "approved", "rejected"] } }
            : { "sellerVerification.status": status };

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [
            { name: safeRegex },
            { email: safeRegex },
            { "sellerApplication.storeName": safeRegex },
        ];
    }

    const skip = (page - 1) * limit;

    const [requests, total] = await Promise.all([
        User.find(filter)
            .select(
                "name email image role status sellerApplication.storeName sellerVerification createdAt"
            )
            .sort({ "sellerVerification.submittedAt": -1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        User.countDocuments(filter),
    ]);

    return {
        requests,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const reviewSellerVerification = async (
    targetUserId: string,
    payload: ReviewSellerVerificationInput
): Promise<IUser> => {
    const seller = await User.findById(targetUserId);
    if (!seller) {
        throw new AppError(404, "Seller not found.");
    }

    if (seller.role !== "seller") {
        throw new AppError(400, "Target user is not a seller.");
    }

    if (seller.sellerVerification?.status !== "pending") {
        throw new AppError(
            400,
            "This seller does not have a pending verification request."
        );
    }

    seller.sellerVerification.status =
        payload.action === "approve" ? "approved" : "rejected";
    seller.sellerVerification.reviewedAt = new Date();

    await seller.save();
    return seller;
};

// ===================== Public Seller Storefront =====================

const getPublicSellerStore = async (sellerId: string) => {
    const sellerObjectId = new Types.ObjectId(sellerId);

    const pipeline: PipelineStage[] = [
        {
            $match: {
                _id: sellerObjectId,
                role: "seller",
                status: "active",
            },
        },
        {
            $lookup: {
                from: "products",
                let: { sid: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$seller", "$$sid"] },
                            status: "approved",
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            totalProducts: { $sum: 1 },
                            totalSales: { $sum: { $ifNull: ["$totalSales", 0] } },
                            avgRating: { $avg: "$averageRating" },
                        },
                    },
                ],
                as: "storeStats",
            },
        },
        {
            $addFields: {
                stats: {
                    $ifNull: [
                        { $arrayElemAt: ["$storeStats", 0] },
                        { totalProducts: 0, totalSales: 0, avgRating: 0 },
                    ],
                },
            },
        },
        {
            $project: {
                _id: 1,
                name: 1,
                image: 1,
                bio: 1,
                storeName: "$sellerApplication.storeName",
                storeDescription: "$sellerApplication.storeDescription",
                portfolioUrl: "$sellerApplication.portfolioUrl",
                expertise: "$sellerApplication.expertise",
                isVerified: { $eq: ["$sellerVerification.status", "approved"] },
                joinedAt: "$createdAt",
                stats: {
                    totalProducts: "$stats.totalProducts",
                    totalSales: "$stats.totalSales",
                    averageRating: { $round: [{ $ifNull: ["$stats.avgRating", 0] }, 1] },
                },
            },
        },
    ];

    const [store] = await User.aggregate(pipeline);
    if (!store) {
        throw new AppError(404, "Seller storefront not found.");
    }

    return store;
};

export const SellerService = {
    applyToBecomeSeller,
    getMySellerStatus,
    getSellerApplications,
    reviewSellerApplication,
    submitSellerVerification,
    getSellerVerificationRequests,
    reviewSellerVerification,
    getPublicSellerStore,
};
