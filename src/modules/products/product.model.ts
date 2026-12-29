import mongoose, { Document, Schema, Types } from "mongoose";

export type ProductStatus = "pending" | "approved" | "rejected";
export type LicenseType = "standard" | "extended" | "commercial";

export interface IDigitalAsset {
    storagePath: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
}

export interface IProduct extends Document {
    _id: Types.ObjectId;
    title: string;
    slug: string;
    shortDescription: string;
    description: string;
    price: number;
    discountPrice?: number | null;
    category: Types.ObjectId;
    seller: Types.ObjectId;
    thumbnail: string;
    previewImages: string[];
    liveDemoUrl?: string;
    tags: string[];
    features: string[];
    version: string;
    licenseType: LicenseType;
    digitalAsset: IDigitalAsset;
    status: ProductStatus;
    rejectionReason?: string;
    isFeatured: boolean;
    averageRating: number;
    totalReviews: number;
    totalSales: number;
    createdAt: Date;
    updatedAt: Date;
}

const digitalAssetSchema = new Schema<IDigitalAsset>(
    {
        storagePath: {
            type: String,
            required: [true, "Digital asset storage path is required"],
            select: false, // ⚠️ পাবলিক API রেসপন্সে প্রাইভেট বাকেটের পাথ কখনোই লিক হবে না
        },
        fileName: {
            type: String,
            required: [true, "Original file name is required"],
            trim: true,
        },
        fileSize: {
            type: Number,
            required: [true, "File size is required"],
            min: [1, "File cannot be empty"],
        },
        mimeType: {
            type: String,
            required: [true, "File MIME type is required"],
            trim: true,
        },
    },
    { _id: false }
);

const productSchema = new Schema<IProduct>(
    {
        title: {
            type: String,
            required: [true, "Product title is required"],
            trim: true,
            minlength: [3, "Title must be at least 3 characters"],
            maxlength: [120, "Title cannot exceed 120 characters"],
        },
        slug: {
            type: String,
            required: [true, "Product slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
        },
        shortDescription: {
            type: String,
            required: [true, "Short description is required"],
            trim: true,
            minlength: [10, "Short description must be at least 10 characters"],
            maxlength: [240, "Short description cannot exceed 240 characters"],
        },
        description: {
            type: String,
            required: [true, "Full product description is required"],
            trim: true,
            minlength: [30, "Description must be at least 30 characters"],
            maxlength: [6000, "Description cannot exceed 6000 characters"],
        },
        price: {
            type: Number,
            required: [true, "Product price is required"],
            min: [1, "Minimum product price is $1"],
            max: [10000, "Maximum product price is $10,000"],
        },
        discountPrice: {
            type: Number,
            min: [0, "Discount price cannot be negative"],
            default: null,
        },
        category: {
            type: Schema.Types.ObjectId,
            ref: "Category",
            required: [true, "Product category is required"],
        },
        seller: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Seller reference is required"],
        },
        thumbnail: {
            type: String,
            required: [true, "Product thumbnail URL is required"],
            trim: true,
        },
        previewImages: {
            type: [String],
            default: [],
        },
        liveDemoUrl: {
            type: String,
            trim: true,
            default: "",
        },
        tags: {
            type: [String],
            default: [],
            set: (tags: string[]) =>
                Array.from(
                    new Set(
                        tags
                            .map((tag) => tag.trim().toLowerCase())
                            .filter((tag) => tag.length > 0)
                    )
                ),
        },
        features: {
            type: [String],
            default: [],
        },
        version: {
            type: String,
            trim: true,
            default: "1.0.0",
        },
        licenseType: {
            type: String,
            enum: ["standard", "extended", "commercial"],
            default: "standard",
        },
        digitalAsset: {
            type: digitalAssetSchema,
            required: [true, "Digital asset metadata is required"],
        },
        status: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending", // সব নতুন প্রোডাক্ট Admin অ্যাপ্রুভালের আগে পাবলিকে যাবে না
        },
        rejectionReason: {
            type: String,
            trim: true,
            default: "",
        },
        isFeatured: {
            type: Boolean,
            default: false,
        },
        averageRating: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
        },
        totalReviews: {
            type: Number,
            default: 0,
            min: 0,
        },
        totalSales: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    {
        timestamps: true,
        collection: "products",
    }
);

// ===================== Challenge 3: MongoDB Indexes =====================
// ১. সার্চের জন্য Weighted Full-Text Index
productSchema.index(
    { title: "text", shortDescription: "text", tags: "text" },
    { weights: { title: 10, tags: 5, shortDescription: 2 }, name: "product_text_search" }
);

// ২. Explore পেজের ফিল্টার + প্রাইস রেঞ্জ + সর্টিংয়ের জন্য Compound Index
productSchema.index({ status: 1, category: 1, price: 1, createdAt: -1 });

// ৩. Seller Dashboard-এ নিজের প্রোডাক্টগুলো দ্রুত লোড করার জন্য
productSchema.index({ seller: 1, status: 1, createdAt: -1 });

// ৪. হোমপেজে Featured, Best Sellers এবং Top Rated সেকশনের জন্য
productSchema.index({ status: 1, isFeatured: -1, totalSales: -1 });
productSchema.index({ status: 1, averageRating: -1 });

export const Product =
    mongoose.models.Product || mongoose.model<IProduct>("Product", productSchema);