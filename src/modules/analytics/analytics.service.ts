import { Types } from "mongoose";
import { Category } from "../categories/category.model";
import { Order } from "../orders/order.model";
import { Payment } from "../payments/payment.model";
import { Product } from "../products/product.model";
import { Review } from "../reviews/review.model";
import { User } from "../users/user.model";
import { AnalyticsRangeQuery } from "./analytics.validation";

const MONTH_LABELS = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
];

const roundCurrency = (value: number): number => {
    return Math.round(value * 100) / 100;
};

interface MonthBucket {
    monthKey: string; // e.g. "2026-12"
    label: string; // e.g. "Dec 2026"
}

/**
 * শেষ N মাসের (ডিফল্ট ৬ মাস) ধারাবাহিক বাকেট ও স্টার্ট ডেট তৈরি করে,
 * যাতে কোনো মাসে সেল না থাকলেও ফ্রন্টএন্ড চার্টে 0 ভ্যালুসহ ধারাবাহিক ডেটা দেখায়
 */
const buildMonthBuckets = (
    months: number
): { startDate: Date; buckets: MonthBucket[] } => {
    const now = new Date();
    const buckets: MonthBucket[] = [];

    for (let i = months - 1; i >= 0; i--) {
        const date = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
        );
        const year = date.getUTCFullYear();
        const monthIndex = date.getUTCMonth();
        const monthStr = String(monthIndex + 1).padStart(2, "0");

        buckets.push({
            monthKey: `${year}-${monthStr}`,
            label: `${MONTH_LABELS[monthIndex]} ${year}`,
        });
    }

    const startDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1)
    );

    return { startDate, buckets };
};

// ===================== 1. Buyer Dashboard Analytics =====================

const getBuyerAnalytics = async (
    buyerId: Types.ObjectId,
    query: AnalyticsRangeQuery
) => {
    const { startDate, buckets } = buildMonthBuckets(query.months);

    const [
        orderOverviewAgg,
        monthlySpendAgg,
        categorySpendAgg,
        buyerUser,
        totalReviews,
        recentOrders,
    ] = await Promise.all([
        Order.aggregate([
            { $match: { buyer: buyerId, paymentStatus: "paid" } },
            {
                $group: {
                    _id: null,
                    totalOrders: { $sum: 1 },
                    totalSpent: { $sum: "$amount" },
                    totalDownloads: { $sum: "$downloadCount" },
                },
            },
        ]),
        Order.aggregate([
            {
                $match: {
                    buyer: buyerId,
                    paymentStatus: "paid",
                    createdAt: { $gte: startDate },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: "%Y-%m",
                            date: { $ifNull: ["$paidAt", "$createdAt"] },
                        },
                    },
                    spent: { $sum: "$amount" },
                    orders: { $sum: 1 },
                },
            },
        ]),
        Order.aggregate([
            { $match: { buyer: buyerId, paymentStatus: "paid" } },
            {
                $lookup: {
                    from: "products",
                    localField: "product",
                    foreignField: "_id",
                    pipeline: [{ $project: { category: 1 } }],
                    as: "productDoc",
                },
            },
            { $unwind: "$productDoc" },
            {
                $lookup: {
                    from: "categories",
                    localField: "productDoc.category",
                    foreignField: "_id",
                    pipeline: [{ $project: { name: 1, slug: 1 } }],
                    as: "categoryDoc",
                },
            },
            { $unwind: "$categoryDoc" },
            {
                $group: {
                    _id: "$categoryDoc._id",
                    categoryName: { $first: "$categoryDoc.name" },
                    categorySlug: { $first: "$categoryDoc.slug" },
                    spent: { $sum: "$amount" },
                    orders: { $sum: 1 },
                },
            },
            { $sort: { spent: -1 } },
            { $limit: 6 },
        ]),
        User.findById(buyerId).select("wishlist").lean(),
        Review.countDocuments({ buyer: buyerId }),
        Order.find({ buyer: buyerId, paymentStatus: "paid" })
            .select("orderNumber amount productSnapshot downloadCount paidAt createdAt")
            .sort({ paidAt: -1, createdAt: -1 })
            .limit(5)
            .lean(),
    ]);

    const overviewRow = orderOverviewAgg[0] as
        | { totalOrders: number; totalSpent: number; totalDownloads: number }
        | undefined;

    const monthlyMap = new Map<string, { spent: number; orders: number }>();
    for (const row of monthlySpendAgg as Array<{
        _id: string;
        spent: number;
        orders: number;
    }>) {
        monthlyMap.set(row._id, {
            spent: roundCurrency(row.spent),
            orders: row.orders,
        });
    }

    const monthlySpending = buckets.map((bucket) => ({
        month: bucket.monthKey,
        label: bucket.label,
        spent: monthlyMap.get(bucket.monthKey)?.spent ?? 0,
        orders: monthlyMap.get(bucket.monthKey)?.orders ?? 0,
    }));

    const categoryBreakdown = (
        categorySpendAgg as Array<{
            _id: Types.ObjectId;
            categoryName: string;
            categorySlug: string;
            spent: number;
            orders: number;
        }>
    ).map((row) => ({
        categoryId: row._id.toString(),
        name: row.categoryName,
        slug: row.categorySlug,
        spent: roundCurrency(row.spent),
        orders: row.orders,
    }));

    return {
        overview: {
            totalOrders: overviewRow?.totalOrders ?? 0,
            totalSpent: roundCurrency(overviewRow?.totalSpent ?? 0),
            totalDownloads: overviewRow?.totalDownloads ?? 0,
            wishlistCount: buyerUser?.wishlist?.length ?? 0,
            reviewsSubmitted: totalReviews,
        },
        charts: {
            monthlySpending,
            categoryBreakdown,
        },
        recentOrders,
    };
};

// ===================== 2. Seller Dashboard Analytics =====================

const getSellerAnalytics = async (
    sellerId: Types.ObjectId,
    query: AnalyticsRangeQuery
) => {
    const { startDate, buckets } = buildMonthBuckets(query.months);

    const [
        salesOverviewAgg,
        monthlyRevenueAgg,
        productStatusAgg,
        topProducts,
        recentSales,
    ] = await Promise.all([
        Order.aggregate([
            { $match: { seller: sellerId, paymentStatus: "paid" } },
            {
                $group: {
                    _id: null,
                    totalSales: { $sum: 1 },
                    grossRevenue: { $sum: "$amount" },
                    platformFees: { $sum: "$platformFee" },
                    netEarnings: { $sum: "$sellerEarnings" },
                    uniqueBuyers: { $addToSet: "$buyer" },
                },
            },
            {
                $project: {
                    _id: 0,
                    totalSales: 1,
                    grossRevenue: 1,
                    platformFees: 1,
                    netEarnings: 1,
                    uniqueBuyersCount: { $size: "$uniqueBuyers" },
                },
            },
        ]),
        Order.aggregate([
            {
                $match: {
                    seller: sellerId,
                    paymentStatus: "paid",
                    createdAt: { $gte: startDate },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: "%Y-%m",
                            date: { $ifNull: ["$paidAt", "$createdAt"] },
                        },
                    },
                    grossRevenue: { $sum: "$amount" },
                    netEarnings: { $sum: "$sellerEarnings" },
                    sales: { $sum: 1 },
                },
            },
        ]),
        Product.aggregate([
            { $match: { seller: sellerId } },
            {
                $group: {
                    _id: "$status",
                    count: { $sum: 1 },
                    totalReviews: { $sum: "$totalReviews" },
                    weightedRatingSum: {
                        $sum: { $multiply: ["$averageRating", "$totalReviews"] },
                    },
                },
            },
        ]),
        Product.find({ seller: sellerId })
            .select(
                "title slug thumbnail price discountPrice status totalSales averageRating totalReviews"
            )
            .sort({ totalSales: -1, averageRating: -1 })
            .limit(5)
            .lean(),
        Order.find({ seller: sellerId, paymentStatus: "paid" })
            .select(
                "orderNumber amount sellerEarnings platformFee productSnapshot paidAt createdAt"
            )
            .populate("buyer", "name email image")
            .sort({ paidAt: -1, createdAt: -1 })
            .limit(5)
            .lean(),
    ]);

    const salesRow = salesOverviewAgg[0] as
        | {
            totalSales: number;
            grossRevenue: number;
            platformFees: number;
            netEarnings: number;
            uniqueBuyersCount: number;
        }
        | undefined;

    const productCounts = { total: 0, approved: 0, pending: 0, rejected: 0 };
    let totalReviews = 0;
    let weightedRatingSum = 0;

    for (const row of productStatusAgg as Array<{
        _id: string;
        count: number;
        totalReviews: number;
        weightedRatingSum: number;
    }>) {
        productCounts.total += row.count;
        totalReviews += row.totalReviews;
        weightedRatingSum += row.weightedRatingSum;

        if (row._id === "approved") productCounts.approved = row.count;
        if (row._id === "pending") productCounts.pending = row.count;
        if (row._id === "rejected") productCounts.rejected = row.count;
    }

    const averageRating =
        totalReviews > 0
            ? Math.round((weightedRatingSum / totalReviews) * 10) / 10
            : 0;

    const monthlyMap = new Map<
        string,
        { grossRevenue: number; netEarnings: number; sales: number }
    >();
    for (const row of monthlyRevenueAgg as Array<{
        _id: string;
        grossRevenue: number;
        netEarnings: number;
        sales: number;
    }>) {
        monthlyMap.set(row._id, {
            grossRevenue: roundCurrency(row.grossRevenue),
            netEarnings: roundCurrency(row.netEarnings),
            sales: row.sales,
        });
    }

    const monthlyRevenue = buckets.map((bucket) => ({
        month: bucket.monthKey,
        label: bucket.label,
        grossRevenue: monthlyMap.get(bucket.monthKey)?.grossRevenue ?? 0,
        netEarnings: monthlyMap.get(bucket.monthKey)?.netEarnings ?? 0,
        sales: monthlyMap.get(bucket.monthKey)?.sales ?? 0,
    }));

    return {
        overview: {
            totalSales: salesRow?.totalSales ?? 0,
            grossRevenue: roundCurrency(salesRow?.grossRevenue ?? 0),
            platformFees: roundCurrency(salesRow?.platformFees ?? 0),
            netEarnings: roundCurrency(salesRow?.netEarnings ?? 0),
            uniqueBuyers: salesRow?.uniqueBuyersCount ?? 0,
            averageRating,
            totalReviews,
            products: productCounts,
        },
        charts: {
            monthlyRevenue,
        },
        topProducts,
        recentSales,
    };
};

// ===================== 3. Admin Platform Analytics =====================

const getAdminAnalytics = async (query: AnalyticsRangeQuery) => {
    const { startDate, buckets } = buildMonthBuckets(query.months);

    const [
        revenueOverviewAgg,
        monthlyRevenueAgg,
        userRoleAgg,
        monthlyUserGrowthAgg,
        productStatusAgg,
        pendingSellerApps,
        pendingSellerVerifications,
        activeCategories,
        topCategoriesAgg,
        topSellersAgg,
        recentPayments,
    ] = await Promise.all([
        Order.aggregate([
            { $match: { paymentStatus: "paid" } },
            {
                $group: {
                    _id: null,
                    totalPaidOrders: { $sum: 1 },
                    grossVolume: { $sum: "$amount" },
                    platformRevenue: { $sum: "$platformFee" },
                    sellerPayouts: { $sum: "$sellerEarnings" },
                },
            },
        ]),
        Order.aggregate([
            {
                $match: {
                    paymentStatus: "paid",
                    createdAt: { $gte: startDate },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: "%Y-%m",
                            date: { $ifNull: ["$paidAt", "$createdAt"] },
                        },
                    },
                    grossVolume: { $sum: "$amount" },
                    platformRevenue: { $sum: "$platformFee" },
                    orders: { $sum: 1 },
                },
            },
        ]),
        User.aggregate([
            {
                $group: {
                    _id: { role: "$role", status: "$status" },
                    count: { $sum: 1 },
                },
            },
        ]),
        User.aggregate([
            { $match: { createdAt: { $gte: startDate } } },
            {
                $group: {
                    _id: {
                        $dateToString: { format: "%Y-%m", date: "$createdAt" },
                    },
                    newUsers: { $sum: 1 },
                },
            },
        ]),
        Product.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        User.countDocuments({ "sellerApplication.status": "pending" }),
        User.countDocuments({ "sellerVerification.status": "pending" }),
        Category.countDocuments({ isActive: true }),
        Order.aggregate([
            { $match: { paymentStatus: "paid" } },
            {
                $lookup: {
                    from: "products",
                    localField: "product",
                    foreignField: "_id",
                    pipeline: [{ $project: { category: 1 } }],
                    as: "productDoc",
                },
            },
            { $unwind: "$productDoc" },
            {
                $lookup: {
                    from: "categories",
                    localField: "productDoc.category",
                    foreignField: "_id",
                    pipeline: [{ $project: { name: 1, slug: 1 } }],
                    as: "categoryDoc",
                },
            },
            { $unwind: "$categoryDoc" },
            {
                $group: {
                    _id: "$categoryDoc._id",
                    name: { $first: "$categoryDoc.name" },
                    slug: { $first: "$categoryDoc.slug" },
                    revenue: { $sum: "$amount" },
                    orders: { $sum: 1 },
                },
            },
            { $sort: { revenue: -1 } },
            { $limit: 6 },
        ]),
        Order.aggregate([
            { $match: { paymentStatus: "paid" } },
            {
                $group: {
                    _id: "$seller",
                    totalSales: { $sum: 1 },
                    grossRevenue: { $sum: "$amount" },
                    netEarnings: { $sum: "$sellerEarnings" },
                },
            },
            { $sort: { grossRevenue: -1 } },
            { $limit: 5 },
            {
                $lookup: {
                    from: "users",
                    localField: "_id",
                    foreignField: "_id",
                    pipeline: [
                        {
                            $project: {
                                name: 1,
                                email: 1,
                                image: 1,
                                storeName: "$sellerApplication.storeName",
                                isVerified: {
                                    $eq: ["$sellerVerification.status", "approved"],
                                },
                            },
                        },
                    ],
                    as: "sellerDoc",
                },
            },
            { $unwind: "$sellerDoc" },
            {
                $project: {
                    _id: 0,
                    sellerId: "$_id",
                    name: "$sellerDoc.name",
                    email: "$sellerDoc.email",
                    image: "$sellerDoc.image",
                    storeName: "$sellerDoc.storeName",
                    isVerified: "$sellerDoc.isVerified",
                    totalSales: 1,
                    grossRevenue: 1,
                    netEarnings: 1,
                },
            },
        ]),
        Payment.find({ status: "succeeded" })
            .populate("buyer", "name email")
            .populate("seller", "name sellerApplication.storeName")
            .populate("product", "title slug")
            .sort({ paidAt: -1, createdAt: -1 })
            .limit(6)
            .lean(),
    ]);

    const revRow = revenueOverviewAgg[0] as
        | {
            totalPaidOrders: number;
            grossVolume: number;
            platformRevenue: number;
            sellerPayouts: number;
        }
        | undefined;

    const usersSummary = {
        total: 0,
        buyers: 0,
        sellers: 0,
        admins: 0,
        blocked: 0,
    };

    for (const row of userRoleAgg as Array<{
        _id: { role: string; status: string };
        count: number;
    }>) {
        usersSummary.total += row.count;
        if (row._id.role === "buyer") usersSummary.buyers += row.count;
        if (row._id.role === "seller") usersSummary.sellers += row.count;
        if (row._id.role === "admin") usersSummary.admins += row.count;
        if (row._id.status === "blocked") usersSummary.blocked += row.count;
    }

    const productsSummary = { total: 0, approved: 0, pending: 0, rejected: 0 };
    for (const row of productStatusAgg as Array<{ _id: string; count: number }>) {
        productsSummary.total += row.count;
        if (row._id === "approved") productsSummary.approved = row.count;
        if (row._id === "pending") productsSummary.pending = row.count;
        if (row._id === "rejected") productsSummary.rejected = row.count;
    }

    const revMap = new Map<
        string,
        { grossVolume: number; platformRevenue: number; orders: number }
    >();
    for (const row of monthlyRevenueAgg as Array<{
        _id: string;
        grossVolume: number;
        platformRevenue: number;
        orders: number;
    }>) {
        revMap.set(row._id, {
            grossVolume: roundCurrency(row.grossVolume),
            platformRevenue: roundCurrency(row.platformRevenue),
            orders: row.orders,
        });
    }

    const userGrowthMap = new Map<string, number>();
    for (const row of monthlyUserGrowthAgg as Array<{
        _id: string;
        newUsers: number;
    }>) {
        userGrowthMap.set(row._id, row.newUsers);
    }

    const monthlyRevenue = buckets.map((bucket) => ({
        month: bucket.monthKey,
        label: bucket.label,
        grossVolume: revMap.get(bucket.monthKey)?.grossVolume ?? 0,
        platformRevenue: revMap.get(bucket.monthKey)?.platformRevenue ?? 0,
        orders: revMap.get(bucket.monthKey)?.orders ?? 0,
    }));

    const monthlyUserGrowth = buckets.map((bucket) => ({
        month: bucket.monthKey,
        label: bucket.label,
        newUsers: userGrowthMap.get(bucket.monthKey) ?? 0,
    }));

    const topCategories = (
        topCategoriesAgg as Array<{
            _id: Types.ObjectId;
            name: string;
            slug: string;
            revenue: number;
            orders: number;
        }>
    ).map((row) => ({
        categoryId: row._id.toString(),
        name: row.name,
        slug: row.slug,
        revenue: roundCurrency(row.revenue),
        orders: row.orders,
    }));

    const topSellers = (
        topSellersAgg as Array<{
            sellerId: Types.ObjectId;
            name: string;
            email: string;
            image?: string;
            storeName?: string;
            isVerified: boolean;
            totalSales: number;
            grossRevenue: number;
            netEarnings: number;
        }>
    ).map((row) => ({
        ...row,
        grossRevenue: roundCurrency(row.grossRevenue),
        netEarnings: roundCurrency(row.netEarnings),
    }));

    return {
        overview: {
            totalPaidOrders: revRow?.totalPaidOrders ?? 0,
            grossVolume: roundCurrency(revRow?.grossVolume ?? 0),
            platformRevenue: roundCurrency(revRow?.platformRevenue ?? 0),
            sellerPayouts: roundCurrency(revRow?.sellerPayouts ?? 0),
            activeCategories,
            users: usersSummary,
            products: productsSummary,
            pendingQueues: {
                sellerApplications: pendingSellerApps,
                sellerVerifications: pendingSellerVerifications,
                productApprovals: productsSummary.pending,
            },
        },
        charts: {
            monthlyRevenue,
            monthlyUserGrowth,
            topCategories,
        },
        topSellers,
        recentPayments,
    };
};

export const AnalyticsService = {
    getBuyerAnalytics,
    getSellerAnalytics,
    getAdminAnalytics,
};
