import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { SellerService } from "./seller.service";
import { GetSellerApplicationsQuery } from "./seller.validation";

const applyToBecomeSeller = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const user = await SellerService.applyToBecomeSeller(req.user._id, req.body);

    return sendResponse(res, {
        statusCode: 201,
        message: "Seller application submitted successfully. Pending admin review.",
        data: user.sellerApplication,
    });
});

const getMySellerStatus = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const status = await SellerService.getMySellerStatus(req.user._id);

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller status retrieved successfully",
        data: status,
    });
});

const getSellerApplications = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetSellerApplicationsQuery;
    const { applications, meta } =
        await SellerService.getSellerApplications(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller applications retrieved successfully",
        meta,
        data: applications,
    });
});

const reviewSellerApplication = catchAsync(
    async (req: Request, res: Response) => {
        const updatedUser = await SellerService.reviewSellerApplication(
            String(req.params.userId),
            req.body
        );

        const actionMessage =
            req.body.action === "approve"
                ? "Seller application approved and user upgraded to seller"
                : "Seller application rejected";

        return sendResponse(res, {
            statusCode: 200,
            message: actionMessage,
            data: updatedUser,
        });
    }
);

const submitSellerVerification = catchAsync(
    async (req: Request, res: Response) => {
        if (!req.user) {
            throw new AppError(401, "Authentication required.");
        }

        const seller = await SellerService.submitSellerVerification(
            req.user._id,
            req.body
        );

        return sendResponse(res, {
            statusCode: 201,
            message: "Seller verification request submitted successfully",
            data: seller.sellerVerification,
        });
    }
);

const getSellerVerificationRequests = catchAsync(
    async (req: Request, res: Response) => {
        const query = req.query as unknown as GetSellerApplicationsQuery;
        const { requests, meta } =
            await SellerService.getSellerVerificationRequests(query);

        return sendResponse(res, {
            statusCode: 200,
            message: "Seller verification requests retrieved successfully",
            meta,
            data: requests,
        });
    }
);

const reviewSellerVerification = catchAsync(
    async (req: Request, res: Response) => {
        const seller = await SellerService.reviewSellerVerification(
            String(req.params.userId),
            req.body
        );

        const actionMessage =
            req.body.action === "approve"
                ? "Seller verified badge granted successfully"
                : "Seller verification request rejected";

        return sendResponse(res, {
            statusCode: 200,
            message: actionMessage,
            data: seller.sellerVerification,
        });
    }
);

const getPublicSellerStore = catchAsync(async (req: Request, res: Response) => {
    const store = await SellerService.getPublicSellerStore(
        String(req.params.sellerId)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller storefront retrieved successfully",
        data: store,
    });
});

export const SellerController = {
    applyToBecomeSeller,
    getMySellerStatus,
    getSellerApplications,
    reviewSellerApplication,
    submitSellerVerification,
    getSellerVerificationRequests,
    reviewSellerVerification,
    getPublicSellerStore,
};
