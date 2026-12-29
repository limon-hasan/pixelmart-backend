import { PipelineStage, Types } from "mongoose";
import { nativeDb } from "../../config/db";
import { AppError } from "../../middlewares/errorHandler";
import { Category, ICategory } from "./category.model";
import {
    CreateCategoryInput,
    GetCategoriesQuery,
    UpdateCategoryInput,
} from "./category.validation";

const generateSlug = (text: string): string => {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
};

const escapeRegex = (text: string): string => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const createCategory = async (
    payload: CreateCategoryInput,
    adminId: Types.ObjectId
): Promise<ICategory> => {
    const slug = payload.slug ? generateSlug(payload.slug) : generateSlug(payload.name);

    if (!slug) {
        throw new AppError(400, "Could not generate a valid slug from the category name.");
    }

    // Case-insensitive ডুপ্লিকেট নাম অথবা একই স্লাগ চেক
    const existing = await Category.findOne({
        $or: [
            { slug },
            { name: { $regex: `^${escapeRegex(payload.name)}$`, $options: "i" } },
        ],
    }).lean();

    if (existing) {
        throw new AppError(409, "A category with this name or slug already exists.");
    }

    const category = await Category.create({
        ...payload,
        slug,
        createdBy: adminId,
    });

    return category;
};

const getAllCategories = async (
    query: GetCategoriesQuery,
    isAdmin = false
) => {
    const matchStage: Record<string, unknown> = {};

    // শুধু Admin চাইলেই inactive ক্যাটাগরি দেখতে পারবে; পাবলিক ইউজার সবসময় শুধু active দেখবে
    if (!isAdmin || !query.includeInactive) {
        matchStage.isActive = true;
    }

    if (query.search) {
        const safeRegex = new RegExp(escapeRegex(query.search), "i");
        matchStage.$or = [{ name: safeRegex }, { description: safeRegex }];
    }

    // Aggregation Pipeline দিয়ে প্রতিটি ক্যাটাগরির approved প্রোডাক্ট সংখ্যা এক কুয়েরিতেই নিয়ে আসা
    const pipeline: PipelineStage[] = [
        { $match: matchStage },
        { $sort: { displayOrder: 1, name: 1 } },
        {
            $lookup: {
                from: "products",
                let: { categoryId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: { $eq: ["$category", "$$categoryId"] },
                            status: "approved",
                        },
                    },
                    { $count: "count" },
                ],
                as: "productStats",
            },
        },
        {
            $addFields: {
                productCount: {
                    $ifNull: [{ $arrayElemAt: ["$productStats.count", 0] }, 0],
                },
            },
        },
        {
            $project: {
                productStats: 0,
            },
        },
    ];

    return Category.aggregate(pipeline);
};

const getCategoryById = async (id: string) => {
    const category = await Category.findById(id).lean();
    if (!category) {
        throw new AppError(404, "Category not found.");
    }
    return category;
};

const updateCategory = async (
    id: string,
    payload: UpdateCategoryInput
): Promise<ICategory> => {
    const existingCategory = await Category.findById(id);
    if (!existingCategory) {
        throw new AppError(404, "Category not found.");
    }

    const updateData: Partial<ICategory> = { ...payload };

    if (payload.slug !== undefined) {
        const normalizedSlug = generateSlug(payload.slug);
        if (!normalizedSlug) {
            throw new AppError(400, "Provided slug is invalid.");
        }
        updateData.slug = normalizedSlug;
    }

    // নাম বা স্লাগ বদলালে অন্য কোনো ক্যাটাগরির সাথে কনফ্লিক্ট হচ্ছে কি না চেক করা
    const duplicateConditions: Record<string, unknown>[] = [];
    if (updateData.name) {
        duplicateConditions.push({
            name: { $regex: `^${escapeRegex(updateData.name)}$`, $options: "i" },
        });
    }
    if (updateData.slug) {
        duplicateConditions.push({ slug: updateData.slug });
    }

    if (duplicateConditions.length > 0) {
        const conflict = await Category.findOne({
            _id: { $ne: existingCategory._id },
            $or: duplicateConditions,
        }).lean();

        if (conflict) {
            throw new AppError(409, "Another category with this name or slug already exists.");
        }
    }

    const updated = await Category.findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: true }
    );

    if (!updated) {
        throw new AppError(404, "Category not found.");
    }

    return updated;
};

const deleteCategory = async (id: string) => {
    const category = await Category.findById(id).lean();
    if (!category) {
        throw new AppError(404, "Category not found.");
    }

    // NoSQL Referential Integrity Check: এই ক্যাটাগরিতে কোনো প্রোডাক্ট থাকলে ডিলিট আটকে দেওয়া
    const linkedProductsCount = await nativeDb
        .collection("products")
        .countDocuments({ category: new Types.ObjectId(id) });

    if (linkedProductsCount > 0) {
        throw new AppError(
            409,
            `Cannot delete category because ${linkedProductsCount} product(s) are linked to it. Reassign them or deactivate this category instead.`
        );
    }

    await Category.findByIdAndDelete(id);
    return { id, name: category.name };
};

export const CategoryService = {
    createCategory,
    getAllCategories,
    getCategoryById,
    updateCategory,
    deleteCategory,
};
