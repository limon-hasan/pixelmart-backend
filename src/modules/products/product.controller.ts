import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { ProductService } from "./product.service";
import {
    GetAdminProductsQuery,
    GetPublicProductsQuery,
    GetSellerProductsQuery,
} from "./product.validation";

const getPublicProducts = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetPublicProductsQuery;
    const { products, meta } = await ProductService.getPublicProducts(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Products retrieved successfully",
        meta,
        data: products,
    });
});

const getPublicProductDetails = catchAsync(
    async (req: Request, res: Response) => {
        const product = await ProductService.getPublicProductDetails(
            String(req.params.identifier),
            req.user
        );

        return sendResponse(res, {
            statusCode: 200,
            message: "Product details retrieved successfully",
            data: product,
        });
    }
);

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

const getAdminProducts = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as unknown as GetAdminProductsQuery;
    const { products, summary, meta } =
        await ProductService.getAdminProducts(query);

    return sendResponse(res, {
        statusCode: 200,
        message: "Admin products queue retrieved successfully",
        meta,
        data: {
            summary,
            products,
        },
    });
});

const moderateProduct = catchAsync(async (req: Request, res: Response) => {
    const updated = await ProductService.moderateProduct(
        String(req.params.id),
        req.body
    );

    const actionMessage =
        req.body.action === "approve"
            ? "Product approved and published to marketplace"
            : "Product rejected";

    return sendResponse(res, {
        statusCode: 200,
        message: actionMessage,
        data: updated,
    });
});

const toggleFeaturedProduct = catchAsync(
    async (req: Request, res: Response) => {
        const result = await ProductService.toggleFeaturedProduct(
            String(req.params.id),
            req.body
        );

        return sendResponse(res, {
            statusCode: 200,
            message: result.isFeatured
                ? "Product marked as featured"
                : "Product removed from featured list",
            data: result,
        });
    }
);

export const ProductController = {
    getPublicProducts,
    getPublicProductDetails,
    createProduct,
    getSellerProducts,
    getSellerProductById,
    updateSellerProduct,
    deleteSellerProduct,
    getAdminProducts,
    moderateProduct,
    toggleFeaturedProduct,
};
