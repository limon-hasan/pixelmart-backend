import crypto from "node:crypto";
import { Types } from "mongoose";
import Stripe from "stripe";
import { env } from "../../config/env";
import {
    getStripeClient,
    PLATFORM_COMMISSION_RATE,
} from "../../config/stripe";
import { StorageService } from "../../config/supabase";
import { AuthenticatedUser } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { Payment } from "../payments/payment.model";
import { IProduct, Product } from "../products/product.model";
import { User } from "../users/user.model";
import { IOrder, Order } from "./order.model";
import {
    CreateCheckoutSessionInput,
    GetOrdersQuery,
    VerifyCheckoutSessionInput,
} from "./order.validation";

const roundCurrency = (value: number): number => {
    return Math.round(value * 100) / 100;
};

const getPrimaryClientUrl = (): string => {
    const firstOrigin = env.CLIENT_URL.split(",")[0]?.trim() || "";
    return firstOrigin.replace(/\/+$/, "");
};

const generateOrderNumber = (): string => {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `PM-${datePart}-${randomPart}`;
};

/**
 * Atomic & Idempotent Order Finalization:
 * Webhook এবং Frontend Verify একই সময়ে হিট করলেও যেন কখনোই ডাবল sales count বা ডুপ্লিকেট Payment লগ না হয়
 */
const finalizePaidOrder = async (
    session: Stripe.Checkout.Session
): Promise<{ order: IOrder; alreadyProcessed: boolean }> => {
    const order = (await Order.findOne({
        stripeSessionId: session.id,
    })) as IOrder | null;

    if (!order) {
        throw new AppError(404, "Order record not found for this payment session.");
    }

    const paymentIntentId =
        typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id || session.id;

    const paidAt = new Date();

    // Atomic Guard: শুধু paymentStatus !== "paid" হলেই আপডেট হবে
    const transitionedOrder = (await Order.findOneAndUpdate(
        { _id: order._id, paymentStatus: { $ne: "paid" } },
        {
            $set: {
                paymentStatus: "paid",
                stripePaymentIntentId: paymentIntentId,
                paidAt,
            },
        },
        { new: true }
    )) as IOrder | null;

    if (!transitionedOrder) {
        return { order, alreadyProcessed: true };
    }

    // শুধুমাত্র যে রিকোয়েস্টটি প্রথমবার status "paid" করল, সেই রিকোয়েস্টই totalSales ও Payment Audit Log তৈরি করবে
    await Promise.all([
        Product.findByIdAndUpdate(transitionedOrder.product, {
            $inc: { totalSales: 1 },
        }),
        Payment.updateOne(
            { stripeSessionId: session.id },
            {
                $setOnInsert: {
                    order: transitionedOrder._id,
                    orderNumber: transitionedOrder.orderNumber,
                    buyer: transitionedOrder.buyer,
                    seller: transitionedOrder.seller,
                    product: transitionedOrder.product,
                    amount: transitionedOrder.amount,
                    platformFee: transitionedOrder.platformFee,
                    sellerEarnings: transitionedOrder.sellerEarnings,
                    currency: transitionedOrder.currency,
                    provider: "stripe",
                    stripeSessionId: session.id,
                    transactionId: paymentIntentId,
                    status: "succeeded",
                    paymentMethod: session.payment_method_types?.[0] || "card",
                    customerEmail: session.customer_details?.email || "",
                    paidAt,
                },
            },
            { upsert: true }
        ),
    ]);

    return { order: transitionedOrder, alreadyProcessed: false };
};

// ===================== 1. Create Stripe Checkout Session =====================

const createCheckoutSession = async (
    buyer: AuthenticatedUser,
    payload: CreateCheckoutSessionInput
) => {
    const product = (await Product.findById(payload.productId).lean()) as
        | (IProduct & { _id: Types.ObjectId })
        | null;

    if (!product || product.status !== "approved") {
        throw new AppError(404, "Product not found or not available for purchase.");
    }

    // নিজের প্রোডাক্ট নিজে কেনা আটকে দেওয়া
    if (product.seller.toString() === buyer.id) {
        throw new AppError(400, "You cannot purchase your own digital product.");
    }

    // সেলার ব্লকড কি না যাচাই
    const seller = await User.findById(product.seller)
        .select("status")
        .lean();

    if (!seller || seller.status === "blocked") {
        throw new AppError(
            400,
            "This product is currently unavailable because the seller account is inactive."
        );
    }

    // ডুপ্লিকেট পারচেজ চেক: বায়ার ইতিমধ্যেই কিনে থাকলে আবার টাকা কাটতে না দেওয়া
    const existingPaidOrder = await Order.findOne({
        buyer: buyer._id,
        product: product._id,
        paymentStatus: "paid",
    })
        .select("_id orderNumber")
        .lean();

    if (existingPaidOrder) {
        throw new AppError(
            409,
            "You have already purchased this digital product. Visit your library to download it."
        );
    }

    // প্রাইস সবসময় সার্ভার-সাইড থেকে হিসাব হবে, ক্লায়েন্ট থেকে নয়
    const amount = roundCurrency(
        typeof product.discountPrice === "number"
            ? product.discountPrice
            : product.price
    );

    if (amount < 0.5) {
        throw new AppError(
            400,
            "Product price is below Stripe's minimum chargeable amount ($0.50)."
        );
    }

    const platformFee = roundCurrency(amount * PLATFORM_COMMISSION_RATE);
    const sellerEarnings = roundCurrency(amount - platformFee);
    const orderNumber = generateOrderNumber();

    const stripe = getStripeClient();
    const clientUrl = getPrimaryClientUrl();

    const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: buyer.email,
        line_items: [
            // বাকি কোড আগের মতোই থাকবে

            {
                price_data: {
                    currency: "usd",
                    unit_amount: Math.round(amount * 100), // Stripe cents-এ নেয়
                    product_data: {
                        name: product.title,
                        description: product.shortDescription.slice(0, 200),
                        images: product.thumbnail ? [product.thumbnail] : [],
                    },
                },
                quantity: 1,
            },
        ],
        metadata: {
            orderNumber,
            buyerId: buyer.id,
            sellerId: product.seller.toString(),
            productId: product._id.toString(),
        },
        success_url: `${clientUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/products/${product.slug}?checkout=cancelled`,
    });

    if (!session.url) {
        throw new AppError(502, "Failed to initialize Stripe checkout URL.");
    }

    const order = await Order.create({
        orderNumber,
        buyer: buyer._id,
        seller: product.seller,
        product: product._id,
        productSnapshot: {
            title: product.title,
            slug: product.slug,
            thumbnail: product.thumbnail,
            price: amount,
            licenseType: product.licenseType,
            version: product.version,
        },
        amount,
        platformFee,
        sellerEarnings,
        currency: "usd",
        paymentStatus: "pending",
        stripeSessionId: session.id,
    });

    return {
        orderId: order._id.toString(),
        orderNumber: order.orderNumber,
        sessionId: session.id,
        checkoutUrl: session.url,
        amount,
    };
};

// ===================== 2. Verify Stripe Checkout Session =====================

const verifyCheckoutSession = async (
    buyer: AuthenticatedUser,
    payload: VerifyCheckoutSessionInput
) => {
    const existingOrder = (await Order.findOne({
        stripeSessionId: payload.sessionId,
    })) as IOrder | null;

    if (!existingOrder) {
        throw new AppError(404, "No order found for the provided session ID.");
    }

    // Ownership Check: শুধু যে বায়ার অর্ডার করেছে (অথবা Admin) সেই ভেরিফাই করতে পারবে
    if (
        existingOrder.buyer.toString() !== buyer.id &&
        buyer.role !== "admin"
    ) {
        throw new AppError(
            403,
            "You do not have permission to verify this checkout session."
        );
    }

    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(payload.sessionId);

    if (session.payment_status !== "paid") {
        if (session.status === "expired" && existingOrder.paymentStatus === "pending") {
            existingOrder.paymentStatus = "expired";
            await existingOrder.save();
        }

        throw new AppError(
            400,
            `Payment is not completed yet (Stripe status: ${session.payment_status}).`
        );
    }

    const { order, alreadyProcessed } = await finalizePaidOrder(session);

    const populatedOrder = await Order.findById(order._id)
        .populate("product", "title slug thumbnail version licenseType digitalAsset.fileName digitalAsset.fileSize")
        .populate("seller", "name image sellerApplication.storeName")
        .lean();

    return {
        order: populatedOrder,
        alreadyProcessed,
    };
};

// ===================== 3. Stripe Webhook Handler =====================

const handleStripeWebhook = async (
    rawBody: Buffer,
    signature: string | undefined
) => {
    const webhookSecret = env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
        throw new AppError(500, "Stripe webhook secret is not configured.");
    }

    if (!signature) {
        throw new AppError(400, "Missing stripe-signature header.");
    }

    const stripe = getStripeClient();
    let event: Stripe.Event;

    try {
        event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err) {
        const message =
            err instanceof Error ? err.message : "Invalid webhook signature";
        throw new AppError(400, `Webhook signature verification failed: ${message}`);
    }

    switch (event.type) {
        case "checkout.session.completed": {
            const session = event.data.object as Stripe.Checkout.Session;
            if (session.payment_status === "paid") {
                await finalizePaidOrder(session);
            }
            break;
        }

        case "checkout.session.expired": {
            const session = event.data.object as Stripe.Checkout.Session;
            await Order.findOneAndUpdate(
                { stripeSessionId: session.id, paymentStatus: "pending" },
                { $set: { paymentStatus: "expired" } }
            );
            break;
        }

        case "checkout.session.async_payment_failed": {
            const session = event.data.object as Stripe.Checkout.Session;
            await Order.findOneAndUpdate(
                { stripeSessionId: session.id, paymentStatus: "pending" },
                { $set: { paymentStatus: "failed" } }
            );
            break;
        }

        default:
            break;
    }

    return { received: true, eventType: event.type };
};

// ===================== 4. Secure 5-Minute Signed Download URL =====================

const generateOrderDownloadUrl = async (
    buyerId: Types.ObjectId,
    orderId: string
) => {
    const order = (await Order.findById(orderId)) as IOrder | null;

    if (!order) {
        throw new AppError(404, "Order not found.");
    }

    // Ownership Check
    if (order.buyer.toString() !== buyerId.toString()) {
        throw new AppError(
            403,
            "Access denied. Only the verified buyer of this order can download the digital asset."
        );
    }

    if (order.paymentStatus !== "paid") {
        throw new AppError(
            403,
            "Download is locked until payment is verified and completed."
        );
    }

    // শুধুমাত্র এখানেই প্রাইভেট বাকেটের storagePath সিলেক্ট করা হচ্ছে
    const product = (await Product.findById(order.product)
        .select(
            "+digitalAsset.storagePath digitalAsset.fileName digitalAsset.fileSize digitalAsset.mimeType title"
        )
        .lean()) as IProduct | null;

    if (!product?.digitalAsset?.storagePath) {
        throw new AppError(
            404,
            "Digital asset file could not be found in storage. Please contact support."
        );
    }

    const { signedUrl, expiresInSeconds } =
        await StorageService.createSignedDownloadUrl(
            product.digitalAsset.storagePath,
            product.digitalAsset.fileName,
            300 // ৫ মিনিট মেয়াদ
        );

    const updatedOrder = (await Order.findByIdAndUpdate(
        order._id,
        {
            $inc: { downloadCount: 1 },
            $set: { lastDownloadedAt: new Date() },
        },
        { new: true }
    ).lean()) as IOrder | null;

    return {
        downloadUrl: signedUrl,
        expiresInSeconds,
        fileName: product.digitalAsset.fileName,
        fileSize: product.digitalAsset.fileSize,
        mimeType: product.digitalAsset.mimeType,
        downloadCount: updatedOrder?.downloadCount ?? order.downloadCount + 1,
    };
};

// ===================== 5. Order History Queries (Buyer / Seller / Admin) =====================

const getBuyerOrders = async (
    buyerId: Types.ObjectId,
    query: GetOrdersQuery
): Promise<{ orders: unknown[]; meta: PaginationMeta }> => {
    const { status, page, limit } = query;
    const filter: Record<string, unknown> = { buyer: buyerId };

    if (status !== "all") {
        filter.paymentStatus = status;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
        Order.find(filter)
            .populate(
                "product",
                "title slug thumbnail version licenseType digitalAsset.fileName digitalAsset.fileSize averageRating"
            )
            .populate("seller", "name image sellerApplication.storeName")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Order.countDocuments(filter),
    ]);

    return {
        orders,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getSellerOrders = async (
    sellerId: Types.ObjectId,
    query: GetOrdersQuery
): Promise<{ orders: unknown[]; meta: PaginationMeta }> => {
    const { status, page, limit } = query;
    const filter: Record<string, unknown> = { seller: sellerId };

    if (status !== "all") {
        filter.paymentStatus = status;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
        Order.find(filter)
            .populate("buyer", "name email image")
            .populate("product", "title slug thumbnail")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Order.countDocuments(filter),
    ]);

    return {
        orders,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getAdminOrders = async (
    query: GetOrdersQuery
): Promise<{ orders: unknown[]; meta: PaginationMeta }> => {
    const { status, page, limit } = query;
    const filter: Record<string, unknown> = {};

    if (status !== "all") {
        filter.paymentStatus = status;
    }

    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
        Order.find(filter)
            .populate("buyer", "name email image")
            .populate("seller", "name email sellerApplication.storeName")
            .populate("product", "title slug thumbnail")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Order.countDocuments(filter),
    ]);

    return {
        orders,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getOrderById = async (viewer: AuthenticatedUser, orderId: string) => {
    const order = await Order.findById(orderId)
        .populate("buyer", "name email image")
        .populate("seller", "name email image sellerApplication.storeName")
        .populate(
            "product",
            "title slug thumbnail version licenseType digitalAsset.fileName digitalAsset.fileSize"
        )
        .lean();

    if (!order) {
        throw new AppError(404, "Order not found.");
    }

    const buyerId =
        (order.buyer as unknown as { _id?: Types.ObjectId })?._id?.toString() ?? "";
    const sellerId =
        (order.seller as unknown as { _id?: Types.ObjectId })?._id?.toString() ?? "";

    const isAuthorized =
        viewer.role === "admin" || viewer.id === buyerId || viewer.id === sellerId;

    if (!isAuthorized) {
        throw new AppError(403, "You do not have permission to view this order.");
    }

    return order;
};

export const OrderService = {
    createCheckoutSession,
    verifyCheckoutSession,
    handleStripeWebhook,
    generateOrderDownloadUrl,
    getBuyerOrders,
    getSellerOrders,
    getAdminOrders,
    getOrderById,
};
