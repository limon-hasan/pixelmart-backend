import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { ProductService } from "./product.service";
import { GetSellerProductsQuery } from "./product.validation";

const createProduct = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const product = await ProductService.createProduct(
        req.user._id,
        req.body,
        req.file
    );

    return sendResponse(res, {
        statusCode: 201,
        message:
            "Digital product created successfully and submitted for admin approval",
        data: product,
    });
});

const getSellerProducts = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const query = req.query as unknown as GetSellerProductsQuery;
    const { products, meta } = await ProductService.getSellerProducts(
        req.user._id,
        query
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller products retrieved successfully",
        meta,
        data: products,
    });
});

const getSellerProductById = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const product = await ProductService.getSellerProductById(
        req.user._id,
        String(req.params.id)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Seller product retrieved successfully",
        data: product,
    });
});

const updateSellerProduct = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const product = await ProductService.updateSellerProduct(
        req.user._id,
        String(req.params.id),
        req.body,
        req.file
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Product updated successfully",
        data: product,
    });
});

const deleteSellerProduct = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const result = await ProductService.deleteSellerProduct(
        req.user._id,
        String(req.params.id)
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Product deleted successfully",
        data: result,
    });
});

export const ProductController = {
    createProduct,
    getSellerProducts,
    getSellerProductById,
    updateSellerProduct,
    deleteSellerProduct,
};
