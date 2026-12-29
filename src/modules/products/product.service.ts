import crypto from "node:crypto";
import { Types } from "mongoose";
import { nativeDb } from "../../config/db";
import { StorageService, UploadedAssetResult } from "../../config/supabase";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { Category } from "../categories/category.model";
import { IProduct, Product } from "./product.model";
import {
    CreateProductInput,
    GetSellerProductsQuery,
    UpdateProductInput,
} from "./product.validation";

const escapeRegex = (text: string): string => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const generateUniqueSlug = async (title: string): Promise<string> => {
    const baseSlug = title
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80);

    const candidate = baseSlug || `product-${Date.now()}`;
    const existing = await Product.findOne({ slug: candidate })
        .select("_id")
        .lean();

    if (!existing) {
        return candidate;
    }

    return `${candidate}-${crypto.randomBytes(3).toString("hex")}`;
};

// ===================== Seller Product CRUD =====================

const createProduct = async (
    sellerId: Types.ObjectId,
    payload: CreateProductInput,
    file?: Express.Multer.File
) => {
    if (!file) {
        throw new AppError(
            400,
            "A digital product asset file is required (form field name: 'asset')."
        );
    }

    // ক্যাটাগরিটি আছে এবং অ্যাক্টিভ কি না যাচাই
    const categoryExists = await Category.findOne({
        _id: payload.category,
        isActive: true,
    })
        .select("_id")
        .lean();

    if (!categoryExists) {
        throw new AppError(404, "Selected category does not exist or is inactive.");
    }

    const slug = await generateUniqueSlug(payload.title);

    // ১. আগে Supabase Private Bucket-এ ফাইল আপলোড করা
    const uploadedAsset = await StorageService.uploadPrivateAsset(
        file,
        sellerId.toString()
    );

    try {
        // ২. ডেটাবেসে প্রোডাক্ট সেভ করা (ডিফল্ট status: "pending")
        const createdProduct = await Product.create({
            ...payload,
            slug,
            seller: sellerId,
            digitalAsset: uploadedAsset,
            status: "pending",
            rejectionReason: "",
        });

        // storagePath বাদ দিয়ে ক্লিন অবজেক্ট রিটার্ন করা
        return Product.findById(createdProduct._id)
            .populate("category", "name slug")
            .lean();
    } catch (error) {
        // Compensation/Rollback: DB রাইট ফেইল করলে Supabase থেকে অরফান ফাইল মুছে ফেলা
        await StorageService.deletePrivateAsset(uploadedAsset.storagePath);
        throw error;
    }
};

const getSellerProducts = async (
    sellerId: Types.ObjectId,
    query: GetSellerProductsQuery
): Promise<{ products: unknown[]; meta: PaginationMeta }> => {
    const { status, search, page, limit } = query;

    const filter: Record<string, unknown> = { seller: sellerId };

    if (status !== "all") {
        filter.status = status;
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ title: safeRegex }, { tags: safeRegex }];
    }

    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
        Product.find(filter)
            .populate("category", "name slug")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Product.countDocuments(filter),
    ]);

    return {
        products,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const getSellerProductById = async (
    sellerId: Types.ObjectId,
    productId: string
) => {
    const product = await Product.findOne({
        _id: productId,
        seller: sellerId,
    })
        .populate("category", "name slug")
        .lean();

    if (!product) {
        throw new AppError(404, "Product not found in your store.");
    }

    return product;
};

const updateSellerProduct = async (
    sellerId: Types.ObjectId,
    productId: string,
    payload: UpdateProductInput,
    file?: Express.Multer.File
) => {
    if (Object.keys(payload).length === 0 && !file) {
        throw new AppError(
            400,
            "Provide at least one field or a new digital asset file to update."
        );
    }

    const existingProduct = (await Product.findById(productId).select(
        "+digitalAsset.storagePath"
    )) as IProduct | null;

    if (!existingProduct) {
        throw new AppError(404, "Product not found.");
    }

    // Ownership Guard: এক সেলার যেন অন্য সেলারের প্রোডাক্ট এডিট করতে না পারে
    if (existingProduct.seller.toString() !== sellerId.toString()) {
        throw new AppError(
            403,
            "You do not have permission to update this product."
        );
    }

    // নতুন ক্যাটাগরি পাঠালে তা অ্যাক্টিভ কি না যাচাই
    if (payload.category) {
        const categoryExists = await Category.findOne({
            _id: payload.category,
            isActive: true,
        })
            .select("_id")
            .lean();

        if (!categoryExists) {
            throw new AppError(
                404,
                "Selected category does not exist or is inactive."
            );
        }
    }

    // আংশিক আপডেটের ক্ষেত্রেও discountPrice < price রুল বজায় রাখা
    const effectivePrice = payload.price ?? existingProduct.price;
    const effectiveDiscount =
        payload.discountPrice !== undefined
            ? payload.discountPrice
            : existingProduct.discountPrice;

    if (
        typeof effectiveDiscount === "number" &&
        effectiveDiscount >= effectivePrice
    ) {
        throw new AppError(
            400,
            "Discount price must be lower than the product price."
        );
    }

    let newUploadedAsset: UploadedAssetResult | null = null;
    const oldStoragePath = existingProduct.digitalAsset?.storagePath;

    if (file) {
        newUploadedAsset = await StorageService.uploadPrivateAsset(
            file,
            sellerId.toString()
        );
    }

    const updateFields: Record<string, unknown> = { ...payload };

    if (newUploadedAsset) {
        updateFields.digitalAsset = newUploadedAsset;
    }

    // কোনো রিজেক্টেড প্রোডাক্ট সেলার ঠিক করে সাবমিট করলে আবার অ্যাডমিন রিভিউয়ের জন্য pending হয়ে যাবে
    if (existingProduct.status === "rejected") {
        updateFields.status = "pending";
        updateFields.rejectionReason = "";
    }

    try {
        const updatedProduct = await Product.findByIdAndUpdate(
            productId,
            { $set: updateFields },
            { new: true, runValidators: true }
        )
            .populate("category", "name slug")
            .lean();

        // নতুন ফাইল সফলভাবে সেভ হলে পুরোনো ফাইল Supabase থেকে ডিলিট করে স্টোরেজ ক্লিন রাখা
        if (newUploadedAsset && oldStoragePath) {
            await StorageService.deletePrivateAsset(oldStoragePath);
        }

        return updatedProduct;
    } catch (error) {
        if (newUploadedAsset) {
            await StorageService.deletePrivateAsset(newUploadedAsset.storagePath);
        }
        throw error;
    }
};

const deleteSellerProduct = async (
    sellerId: Types.ObjectId,
    productId: string
) => {
    const product = (await Product.findById(productId).select(
        "+digitalAsset.storagePath"
    )) as IProduct | null;

    if (!product) {
        throw new AppError(404, "Product not found.");
    }

    // Ownership Guard
    if (product.seller.toString() !== sellerId.toString()) {
        throw new AppError(
            403,
            "You do not have permission to delete this product."
        );
    }

    // কোনো বায়ার ইতিমধ্যেই কিনে থাকলে ডিলিট ব্লক করা, যাতে বায়ারের ডাউনলোড অ্যাক্সেস নষ্ট না হয়
    const paidOrdersCount = await nativeDb
        .collection("orders")
        .countDocuments({ product: product._id, paymentStatus: "paid" });

    if (product.totalSales > 0 || paidOrdersCount > 0) {
        throw new AppError(
            409,
            "Cannot delete a product that already has completed purchases so buyers retain download access."
        );
    }

    const storagePath = product.digitalAsset?.storagePath;
    await Product.findByIdAndDelete(productId);

    if (storagePath) {
        await StorageService.deletePrivateAsset(storagePath);
    }

    return { id: productId, title: product.title };
};

export const ProductService = {
    createProduct,
    getSellerProducts,
    getSellerProductById,
    updateSellerProduct,
    deleteSellerProduct,
};
