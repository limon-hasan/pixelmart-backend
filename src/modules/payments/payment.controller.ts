import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { PaymentService } from "./payment.service";
import { GetPaymentsQuery } from "./payment.validation";

const getAdminPayments = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetPaymentsQuery;
    const { payments, summary, meta } =
        await PaymentService.getAdminPayments(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Platform payment audit logs retrieved successfully",
        meta,
        data: {
            summary,
            payments,
        },
    });
});

const getSellerPayments = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as GetPaymentsQuery;
    const { payments, summary, meta } = await PaymentService.getSellerPayments(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller earnings and payment logs retrieved successfully",
        meta,
        data: {
            summary,
            payments,
        },
    });
});

const getPaymentById = catchAsync(async (req: Request, res: Response) => {
    const payment = await PaymentService.getPaymentById(String(req.params.id));

    return sendResponse(res, {
        statusCode: 200,
        message: "Payment transaction details retrieved successfully",
        data: payment,
    });
});

export const PaymentController = {
    getAdminPayments,
    getSellerPayments,
    getPaymentById,
};

