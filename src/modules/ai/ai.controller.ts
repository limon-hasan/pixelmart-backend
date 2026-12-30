import { Request, Response } from "express";
import { catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { AiService } from "./ai.service";
import { SimilarProductsQuery } from "./ai.validation";

const recommendProducts = catchAsync(async (req: Request, res: Response) => {
    const result = await AiService.recommendProducts(req.body);

    return sendResponse(res, {
        statusCode: 200,
        message: "AI product recommendations generated successfully",
        data: result,
    });
});

const getSimilarProducts = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as SimilarProductsQuery;
    const result = await AiService.getSimilarProducts(
        String(req.params.productId),
        query.limit
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Similar product recommendations retrieved successfully",
        data: result,
    });
});

const generateListingCopy = catchAsync(async (req: Request, res: Response) => {
    const result = await AiService.generateListingCopy(req.body);

    return sendResponse(res, {
        statusCode: 200,
        message: "Product listing copy generated successfully",
        data: result,
    });
});

export const AiController = {
    recommendProducts,
    getSimilarProducts,
    generateListingCopy,
};
