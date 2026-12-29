import crypto from "node:crypto";
import { PipelineStage, Types } from "mongoose";
import { nativeDb } from "../../config/db";
import { StorageService, UploadedAssetResult } from "../../config/supabase";
import { AuthenticatedUser } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/errorHandler";
import { PaginationMeta } from "../../utils/sendResponse";
import { Category } from "../categories/category.model";
import { User } from "../users/user.model";
import { IProduct, Product } from "./product.model";
import {
    CreateProductInput,
    GetAdminProductsQuery,
    GetPublicProductsQuery,
    GetSellerProductsQuery,
    ModerateProductInput,
    ToggleFeaturedInput,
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

// ===================== Public Explore & Product Details =====================

const getPublicProducts = async (
    query: GetPublicProductsQuery
): Promise<{ products: unknown[]; meta: PaginationMeta }> => {
    const {
        search,
        category,
        sellerId,
        licenseType,
        minPrice,
        maxPrice,
        minRating,
        isFeatured,
        sortBy,
        page,
        limit,
    } = query;

    const baseMatch: Record<string, unknown> = { status: "approved" };

    // ক্যাটাগরি ObjectId অথবা slug যেটাই আসুক, তা রিজলভ করে ফিল্টার করা
    if (category) {
        if (Types.ObjectId.isValid(category)) {
            baseMatch.category = new Types.ObjectId(category);
        } else {
            const matchedCategory = await Category.findOne({
                slug: category.toLowerCase(),
                isActive: true,
            })
                .select("_id")
                .lean();

            if (!matchedCategory) {
                return {
                    products: [],
                    meta: { page, limit, total: 0, totalPages: 0 },
                };
            }

            baseMatch.category = matchedCategory._id;
        }
    }

    if (sellerId) {
        baseMatch.seller = new Types.ObjectId(sellerId);
    }

    if (licenseType) {
        baseMatch.licenseType = licenseType;
    }

    if (typeof isFeatured === "boolean") {
        baseMatch.isFeatured = isFeatured;
    }

    if (typeof minRating === "number") {
        baseMatch.averageRating = { $gte: minRating };
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        baseMatch.$or = [
            { title: safeRegex },
            { shortDescription: safeRegex },
            { tags: safeRegex },
        ];
    }

    // discountPrice থাকলে সেটাকেই effectivePrice ধরে প্রাইস রেঞ্জ ও সর্টিং হিসাব করা
    const priceMatch: Record<string, unknown> = {};
    if (typeof minPrice === "number") {
        priceMatch.$gte = minPrice;
    }
    if (typeof maxPrice === "number") {
        priceMatch.$lte = maxPrice;
    }

    const sortMap: Record<GetPublicProductsQuery["sortBy"], Record<string, 1 | -1>> =
    {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        price_asc: { effectivePrice: 1, createdAt: -1 },
        price_desc: { effectivePrice: -1, createdAt: -1 },
        popular: { totalSales: -1, averageRating: -1, createdAt: -1 },
        top_rated: { averageRating: -1, totalReviews: -1, totalSales: -1 },
    };

    const skip = (page - 1) * limit;

    const pipeline: PipelineStage[] = [
        { $match: baseMatch },
        {
            $addFields: {
                effectivePrice: { $ifNull: ["$discountPrice", "$price"] },
            },
        },
        ...(Object.keys(priceMatch).length > 0
            ? [{ $match: { effectivePrice: priceMatch } }]
            : []),
        // ব্লকড সেলারের প্রোডাক্ট পাবলিক এক্সপ্লোরে যেন না দেখায়
        {
            $lookup: {
                from: "users",
                localField: "seller",
                foreignField: "_id",
                pipeline: [
                    { $match: { status: "active" } },
                    {
                        $project: {
                            _id: 1,
                            name: 1,
                            image: 1,
                            storeName: "$sellerApplication.storeName",
                            isVerified: { $eq: ["$sellerVerification.status", "approved"] },
                        },
                    },
                ],
                as: "sellerInfo",
            },
        },
        { $unwind: "$sellerInfo" },
        {
            $lookup: {
                from: "categories",
                localField: "category",
                foreignField: "_id",
                pipeline: [{ $project: { _id: 1, name: 1, slug: 1, icon: 1 } }],
                as: "categoryInfo",
            },
        },
        {
            $addFields: {
                seller: "$sellerInfo",
                category: { $arrayElemAt: ["$categoryInfo", 0] },
            },
        },
        {
            // ⚠️ Aggregation-এ schema select: false কাজ করে না, তাই storagePath এক্সপ্লিসিটলি বাদ দেওয়া হলো
            $project: {
                sellerInfo: 0,
                categoryInfo: 0,
                "digitalAsset.storagePath": 0,
                rejectionReason: 0,
            },
        },
        {
            $facet: {
                items: [
                    { $sort: sortMap[sortBy] },
                    { $skip: skip },
                    { $limit: limit },
                ],
                totalCount: [{ $count: "count" }],
            },
        },
    ];

    const [aggregated] = await Product.aggregate(pipeline);
    const products: unknown[] = aggregated?.items ?? [];
    const total: number = aggregated?.totalCount?.[0]?.count ?? 0;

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

const getPublicProductDetails = async (
    identifier: string,
    viewer?: AuthenticatedUser
) => {
    const filter = Types.ObjectId.isValid(identifier)
        ? { _id: new Types.ObjectId(identifier) }
        : { slug: identifier.toLowerCase() };

    const product = await Product.findOne(filter)
        .populate("category", "name slug icon")
        .populate(
            "seller",
            "name image bio status sellerApplication.storeName sellerApplication.expertise sellerVerification.status"
        )
        .lean();

    if (!product) {
        throw new AppError(404, "Product not found.");
    }

    const populatedSeller = product.seller as unknown as {
        _id?: Types.ObjectId;
        status?: string;
        name?: string;
        image?: string;
        bio?: string;
        sellerApplication?: { storeName?: string; expertise?: string };
        sellerVerification?: { status?: string };
    } | null;

    const sellerIdStr = populatedSeller?._id?.toString() ?? "";
    const isOwner = Boolean(viewer && viewer.id === sellerIdStr);
    const isAdmin = viewer?.role === "admin";

    // অ-অ্যাপ্রুভড প্রোডাক্ট বা ব্লকড সেলারের প্রোডাক্ট শুধু ওনার বা অ্যাডমিন দেখতে পারবে
    if (
        (product.status !== "approved" || populatedSeller?.status === "blocked") &&
        !isOwner &&
        !isAdmin
    ) {
        throw new AppError(404, "Product not found or unavailable.");
    }

    const categoryId =
        (product.category as unknown as { _id?: Types.ObjectId })?._id ??
        product.category;

    const [relatedProducts, wishlistMatch, paidOrder] = await Promise.all([
        Product.find({
            _id: { $ne: product._id },
            category: categoryId,
            status: "approved",
        })
            .select(
                "title slug shortDescription price discountPrice thumbnail averageRating totalReviews totalSales licenseType"
            )
            .populate("category", "name slug")
            .sort({ totalSales: -1, averageRating: -1 })
            .limit(4)
            .lean(),
        viewer
            ? User.exists({ _id: viewer._id, wishlist: product._id })
            : Promise.resolve(null),
        viewer
            ? nativeDb.collection("orders").findOne(
                {
                    buyer: viewer._id,
                    product: product._id,
                    paymentStatus: "paid",
                },
                { projection: { _id: 1 } }
            )
            : Promise.resolve(null),
    ]);

    return {
        ...product,
        effectivePrice: product.discountPrice ?? product.price,
        seller: populatedSeller
            ? {
                _id: populatedSeller._id,
                name: populatedSeller.name,
                image: populatedSeller.image,
                bio: populatedSeller.bio,
                storeName: populatedSeller.sellerApplication?.storeName ?? "",
                expertise: populatedSeller.sellerApplication?.expertise ?? "",
                isVerified: populatedSeller.sellerVerification?.status === "approved",
            }
            : null,
        viewerContext: {
            isOwner,
            isWishlisted: Boolean(wishlistMatch),
            hasPurchased: Boolean(paidOrder),
        },
        relatedProducts,
    };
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

    const uploadedAsset = await StorageService.uploadPrivateAsset(
        file,
        sellerId.toString()
    );

    try {
        const createdProduct = await Product.create({
            ...payload,
            slug,
            seller: sellerId,
            digitalAsset: uploadedAsset,
            status: "pending",
            rejectionReason: "",
        });

        return Product.findById(createdProduct._id)
            .populate("category", "name slug")
            .lean();
    } catch (error) {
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

    if (existingProduct.seller.toString() !== sellerId.toString()) {
        throw new AppError(
            403,
            "You do not have permission to update this product."
        );
    }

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

    if (product.seller.toString() !== sellerId.toString()) {
        throw new AppError(
            403,
            "You do not have permission to delete this product."
        );
    }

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

// ===================== Admin Product Moderation =====================

const getAdminProducts = async (
    query: GetAdminProductsQuery
): Promise<{
    products: unknown[];
    summary: { pending: number; approved: number; rejected: number };
    meta: PaginationMeta;
}> => {
    const { status, search, category, isFeatured, page, limit } = query;

    const filter: Record<string, unknown> = {};

    if (status !== "all") {
        filter.status = status;
    }

    if (category) {
        filter.category = new Types.ObjectId(category);
    }

    if (typeof isFeatured === "boolean") {
        filter.isFeatured = isFeatured;
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ title: safeRegex }, { tags: safeRegex }];
    }

    const skip = (page - 1) * limit;

    const [products, total, statusBuckets] = await Promise.all([
        Product.find(filter)
            .populate("category", "name slug")
            .populate("seller", "name email sellerApplication.storeName status")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Product.countDocuments(filter),
        Product.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
    ]);

    const summary = { pending: 0, approved: 0, rejected: 0 };
    for (const bucket of statusBuckets as Array<{ _id: string; count: number }>) {
        if (bucket._id === "pending") summary.pending = bucket.count;
        if (bucket._id === "approved") summary.approved = bucket.count;
        if (bucket._id === "rejected") summary.rejected = bucket.count;
    }

    return {
        products,
        summary,
        meta: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
};

const moderateProduct = async (
    productId: string,
    payload: ModerateProductInput
) => {
    const product = await Product.findById(productId);
    if (!product) {
        throw new AppError(404, "Product not found.");
    }

    if (payload.action === "approve") {
        product.status = "approved";
        product.rejectionReason = "";
    } else {
        product.status = "rejected";
        product.rejectionReason = payload.rejectionReason || "";
        product.isFeatured = false; // রিজেক্টেড প্রোডাক্ট কখনোই Featured থাকতে পারবে না
    }

    await product.save();

    return Product.findById(product._id)
        .populate("category", "name slug")
        .populate("seller", "name email sellerApplication.storeName")
        .lean();
};

const toggleFeaturedProduct = async (
    productId: string,
    payload: ToggleFeaturedInput
) => {
    const product = await Product.findById(productId);
    if (!product) {
        throw new AppError(404, "Product not found.");
    }

    if (payload.isFeatured && product.status !== "approved") {
        throw new AppError(
            400,
            "Only approved products can be marked as featured."
        );
    }

    product.isFeatured = payload.isFeatured;
    await product.save();

    return {
        id: product._id.toString(),
        title: product.title,
        isFeatured: product.isFeatured,
    };
};

export const ProductService = {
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
