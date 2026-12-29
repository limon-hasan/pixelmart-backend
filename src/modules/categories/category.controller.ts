import { Request, Response } from "express";
import { AppError, catchAsync } from "../../middlewares/errorHandler";
import { sendResponse } from "../../utils/sendResponse";
import { CategoryService } from "./category.service";
import { GetCategoriesQuery } from "./category.validation";

const createCategory = catchAsync(async (req: Request, res: Response) => {
    if (!req.user) {
        throw new AppError(401, "Authentication required.");
    }

    const category = await CategoryService.createCategory(req.body, req.user._id);

    return sendResponse(res, {
        statusCode: 201,
        message: "Category created successfully",
        data: category,
    });
});

const getAllCategories = catchAsync(async (req: Request, res: Response) => {
    const isAdmin = req.user?.role === "admin";
    const query = req.query as unknown as GetCategoriesQuery;

    const categories = await CategoryService.getAllCategories(query, isAdmin);

    return sendResponse(res, {
        statusCode: 200,
        message: "Categories retrieved successfully",
        data: categories,
    });
});

const getCategoryById = catchAsync(async (req: Request, res: Response) => {
    const category = await CategoryService.getCategoryById(String(req.params.id));

    return sendResponse(res, {
        statusCode: 200,
        message: "Category retrieved successfully",
        data: category,
    });
});

const updateCategory = catchAsync(async (req: Request, res: Response) => {
    const category = await CategoryService.updateCategory(
        String(req.params.id),
        req.body
    );

    return sendResponse(res, {
        statusCode: 200,
        message: "Category updated successfully",
        data: category,
    });
});

const deleteCategory = catchAsync(async (req: Request, res: Response) => {
    const result = await CategoryService.deleteCategory(String(req.params.id));

    return sendResponse(res, {
        statusCode: 200,
        message: "Category deleted successfully",
        data: result,
    });
});

export const CategoryController = {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory,
};
