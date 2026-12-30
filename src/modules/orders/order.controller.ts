import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { OrderService } from "./order.service";
import { GetOrdersQuery } from "./order.validation";

const createCheckoutSession = catchAsync(
    async (req: Request, res: Response) => {
        if (!req.user) {
            throw new AppError(401, "Authentication required.");
        }

        const result = await OrderService.createCheckoutSession(req.user, req.body);

        return sendResponse(res, {
            statusCode: 201,
            message: "Stripe checkout session created successfully",
            data: result,
        });
    }
);

const verifyCheckoutSession = catchAsync(
    async (req: Request, res: Response) => {
        if (!req.user) {
            throw new AppError(401, "Authentication required.");
        }

        const result = await OrderService.verifyCheckoutSession(req.user, req.body);

        return sendResponse(res, {
            statusCode: 200,
            message: result.alreadyProcessed
                ? "Order payment was already verified"
                : "Payment verified and digital product unlocked successfully",
            data: result.order,
        });
    }
);

const handleStripeWebhook = catchAsync(async (req: Request, res: Response) => {
    const signature = req.headers["stripe-signature"];
    const normalizedSignature = Array.isArray(signature)
        ? signature[0]
        : signature;

    if (!Buffer.isBuffer(req.body)) {
        throw new AppError(
            400,
            "Webhook endpoint requires a raw request body buffer."
        );
    }

    const result = await OrderService.handleStripeWebhook(
        req.body,
        normalizedSignature
    );

    return res.status(200).json(result);
});

const generateOrderDownloadUrl = catchAsync(
    async (req: Request, res: Response) => {
        if (!req.user) {
            throw new AppError(401, "Authentication required.");
        }

        const result = await OrderService.generateOrderDownloadUrl(
            req.user._id,
            String(req.params.id)
        );

        return sendResponse(res, {
            statusCode: 200,
            message: "Secure download link generated (valid for 5 minutes)",
            data: result,
        });
    }
);

const getBuyerOrders = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as GetOrdersQuery;
    const { orders, meta } = await OrderService.getBuyerOrders(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Buyer orders retrieved successfully",
        meta,
        data: orders,
    });
});

const getSellerOrders = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as GetOrdersQuery;
    const { orders, meta } = await OrderService.getSellerOrders(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller sales orders retrieved successfully",
        meta,
        data: orders,
    });
});

const getAdminOrders = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetOrdersQuery;
    const { orders, meta } = await OrderService.getAdminOrders(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "All platform orders retrieved successfully",
        meta,
        data: orders,
    });
});

const getOrderById = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const order = await OrderService.getOrderById(
        req.user,
        String(req.params.id)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Order details retrieved successfully",
        data: order,
    });
});

export const OrderController = {
    createCheckoutSession,
    verifyCheckoutSession,
    handleStripeWebhook,
    generateOrderDownloadUrl,
    getBuyerOrders,
    getSellerOrders,
    getAdminOrders,
    getOrderById,
};
