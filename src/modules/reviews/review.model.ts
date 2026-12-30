import mongoose, { Document, Schema, Types } from "mongoose";

export interface ISellerReply {
    comment: string;
    repliedAt: Date;
}

export interface IReview extends Document {
    _id: Types.ObjectId;
    product: Types.ObjectId;
    buyer: Types.ObjectId;
    order: Types.ObjectId;
    rating: number;
    comment: string;
    isVerifiedPurchase: boolean;
    sellerReply?: ISellerReply;
    createdAt: Date;
    updatedAt: Date;
}

const sellerReplySchema = new Schema<ISellerReply>(
    {
        comment: {
            type: String,
            required: true,
            trim: true,
            maxlength: [600, "Seller reply cannot exceed 600 characters"],
        },
        repliedAt: {
            type: Date,
            default: Date.now,
        },
    },
    { _id: false }
);

const reviewSchema = new Schema<IReview>(
    {
        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            required: [true, "Product reference is required"],
        },
        buyer: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Buyer reference is required"],
        },
        order: {
            type: Schema.Types.ObjectId,
            ref: "Order",
            required: [true, "Verified paid order reference is required"],
        },
        rating: {
            type: Number,
            required: [true, "Rating is required"],
            min: [1, "Rating must be at least 1 star"],
            max: [5, "Rating cannot exceed 5 stars"],
        },
        comment: {
            type: String,
            required: [true, "Review comment is required"],
            trim: true,
            minlength: [5, "Review comment must be at least 5 characters"],
            maxlength: [1000, "Review comment cannot exceed 1000 characters"],
        },
        isVerifiedPurchase: {
            type: Boolean,
            default: true,
        },
        sellerReply: {
            type: sellerReplySchema,
            default: undefined,
        },
    },
    {
        timestamps: true,
        collection: "reviews",
    }
);

// ===================== MongoDB Indexes =====================
// ১. একজন বায়ার একই প্রোডাক্টে সর্বোচ্চ ১টি রিভিউ দিতে পারবে (Database-level guarantee)
reviewSchema.index({ product: 1, buyer: 1 }, { unique: true });
// ২. প্রোডাক্ট ডিটেইলস পেজে রিভিউ দ্রুত লোড ও অ্যাগ্রিগেট করার জন্য
reviewSchema.index({ product: 1, createdAt: -1 });
reviewSchema.index({ buyer: 1, createdAt: -1 });

export const Review =
    mongoose.models.Review || mongoose.model<IReview>("Review", reviewSchema);
