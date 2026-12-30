import { Types } from "mongoose";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { Payment } from "./payment.model";
import { GetPaymentsQuery } from "./payment.validation";

const escapeRegex = (text: string): string => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const roundCurrency = (value: number): number => {
    return Math.round(value * 100) / 100;
};

const buildPaymentFilter = (
    query: GetPaymentsQuery,
    sellerId?: Types.ObjectId
): Record<string, unknown> => {
    const { status, search, fromDate, toDate } = query;
    const filter: Record<string, unknown> = {};

    if (sellerId) {
        filter.seller = sellerId;
    }

    if (status !== "all") {
        filter.status = status;
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [
            { orderNumber: safeRegex },
            { transactionId: safeRegex },
            { customerEmail: safeRegex },
        ];
    }

    if (fromDate || toDate) {
        const dateRange: Record<string, Date> = {};
        if (fromDate) {
            dateRange.$gte = new Date(fromDate);
        }
        if (toDate) {
            const endDate = new Date(toDate);
            // YYYY-MM-DD পাঠালে ওই দিনের শেষ মুহূর্ত (23:59:59.999) পর্যন্ত ধরবে
            if (toDate.length <= 10) {
                endDate.setUTCHours(23, 59, 59, 999);
            }
            dateRange.$lte = endDate;
        }
        filter.paidAt = dateRange;
    }

    return filter;
};

const getAdminPayments = async (
    query: GetPaymentsQuery
): Promise<{
    payments: unknown[];
    summary: {
        totalTransactions: number;
        grossVolume: number;
        platformRevenue: number;
        sellerPayouts: number;
    };
    meta: PaginationMeta;
}> => {
    const { page, limit } = query;
    const filter = buildPaymentFilter(query);
    const skip = (page - 1) * limit;

    const summaryMatch = { ...filter, status: "succeeded" };

    const [payments, total, summaryAgg] = await Promise.all([
        Payment.find(filter)
            .populate("buyer", "name email image")
            .populate("seller", "name email sellerApplication.storeName")
            .populate("product", "title slug thumbnail")
            .sort({ paidAt: -1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Payment.countDocuments(filter),
        Payment.aggregate([
            { $match: summaryMatch },
            {
                $group: {
                    _id: null,
                    totalTransactions: { $sum: 1 },
                    grossVolume: { $sum: "$amount" },
                    platformRevenue: { $sum: "$platformFee" },
                    sellerPayouts: { $sum: "$sellerEarnings" },
                },
            },
        ]),
    ]);

    const totals = summaryAgg[0] as
        | {
            totalTransactions: number;
            grossVolume: number;
            platformRevenue: number;
            sellerPayouts: number;
        }
        | undefined;

    return {
        payments,
        summary: {
            totalTransactions: totals?.totalTransactions ?? 0,
            grossVolume: roundCurrency(totals?.grossVolume ?? 0),
            platformRevenue: roundCurrency(totals?.platformRevenue ?? 0),
            sellerPayouts: roundCurrency(totals?.sellerPayouts ?? 0),
        },
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getSellerPayments = async (
    sellerId: Types.ObjectId,
    query: GetPaymentsQuery
): Promise<{
    payments: unknown[];
    summary: {
        totalTransactions: number;
        grossSales: number;
        platformFees: number;
        netEarnings: number;
    };
    meta: PaginationMeta;
}> => {
    const { page, limit } = query;
    const filter = buildPaymentFilter(query, sellerId);
    const skip = (page - 1) * limit;

    const summaryMatch = { ...filter, status: "succeeded" };

    const [payments, total, summaryAgg] = await Promise.all([
        Payment.find(filter)
            .populate("buyer", "name email image")
            .populate("product", "title slug thumbnail")
            .sort({ paidAt: -1, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Payment.countDocuments(filter),
        Payment.aggregate([
            { $match: summaryMatch },
            {
                $group: {
                    _id: null,
                    totalTransactions: { $sum: 1 },
                    grossSales: { $sum: "$amount" },
                    platformFees: { $sum: "$platformFee" },
                    netEarnings: { $sum: "$sellerEarnings" },
                },
            },
        ]),
    ]);

    const totals = summaryAgg[0] as
        | {
            totalTransactions: number;
            grossSales: number;
            platformFees: number;
            netEarnings: number;
        }
        | undefined;

    return {
        payments,
        summary: {
            totalTransactions: totals?.totalTransactions ?? 0,
            grossSales: roundCurrency(totals?.grossSales ?? 0),
            platformFees: roundCurrency(totals?.platformFees ?? 0),
            netEarnings: roundCurrency(totals?.netEarnings ?? 0),
        },
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getPaymentById = async (paymentId: string) => {
    const payment = await Payment.findById(paymentId)
        .populate("order", "orderNumber paymentStatus downloadCount")
        .populate("buyer", "name email image")
        .populate("seller", "name email sellerApplication.storeName")
        .populate("product", "title slug thumbnail price")
        .lean();

    if (!payment) {
        throw new AppError(404, "Payment transaction record not found.");
    }

    return payment;
};

export const PaymentService = {
    getAdminPayments,
    getSellerPayments,
    getPaymentById,
};
