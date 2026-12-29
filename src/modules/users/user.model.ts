import mongoose, { Document, Schema, Types } from "mongoose";

export type UserRole = "buyer" | "seller" | "admin";
export type AccountStatus = "active" | "blocked";
export type ApplicationStatus = "none" | "pending" | "approved" | "rejected";

export interface ISellerApplication {
    storeName: string;
    storeDescription: string;
    portfolioUrl?: string;
    expertise?: string;
    status: ApplicationStatus;
    rejectionReason?: string;
    appliedAt?: Date;
    reviewedAt?: Date;
}

export interface ISellerVerification {
    status: ApplicationStatus;
    portfolioProof?: string;
    note?: string;
    submittedAt?: Date;
    reviewedAt?: Date;
}

export interface IUser extends Document {
    _id: Types.ObjectId;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string;
    role: UserRole;
    status: AccountStatus;
    phone?: string;
    bio?: string;
    sellerApplication: ISellerApplication;
    // Optional features (6-collection design অক্ষুণ্ণ রাখতে embedded রাখা হলো)
    wishlist: Types.ObjectId[];
    sellerVerification: ISellerVerification;
    createdAt: Date;
    updatedAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
    {
        storeName: { type: String, trim: true, default: "" },
        storeDescription: { type: String, trim: true, default: "" },
        portfolioUrl: { type: String, trim: true, default: "" },
        expertise: { type: String, trim: true, default: "" },
        status: {
            type: String,
            enum: ["none", "pending", "approved", "rejected"],
            default: "none",
        },
        rejectionReason: { type: String, trim: true, default: "" },
        appliedAt: { type: Date },
        reviewedAt: { type: Date },
    },
    { _id: false }
);

const sellerVerificationSchema = new Schema<ISellerVerification>(
    {
        status: {
            type: String,
            enum: ["none", "pending", "approved", "rejected"],
            default: "none",
        },
        portfolioProof: { type: String, trim: true, default: "" },
        note: { type: String, trim: true, default: "" },
        submittedAt: { type: Date },
        reviewedAt: { type: Date },
    },
    { _id: false }
);

const userSchema = new Schema<IUser>(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        emailVerified: {
            type: Boolean,
            default: false,
        },
        image: {
            type: String,
            default: "",
        },
        role: {
            type: String,
            enum: ["buyer", "seller", "admin"],
            default: "buyer",
        },
        status: {
            type: String,
            enum: ["active", "blocked"],
            default: "active",
        },
        phone: {
            type: String,
            trim: true,
            default: "",
        },
        bio: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "",
        },
        sellerApplication: {
            type: sellerApplicationSchema,
            default: () => ({
                storeName: "",
                storeDescription: "",
                portfolioUrl: "",
                expertise: "",
                status: "none",
                rejectionReason: "",
            }),
        },
        wishlist: [
            {
                type: Schema.Types.ObjectId,
                ref: "Product",
            },
        ],
        sellerVerification: {
            type: sellerVerificationSchema,
            default: () => ({
                status: "none",
                portfolioProof: "",
                note: "",
            }),
        },
    },
    {
        timestamps: true,
        collection: "users", // Better Auth-এর modelName: "users"-এর সাথে সরাসরি মিলে যাবে
    }
);

// Challenge 3: Frequently queried fields-এর ওপর MongoDB Indexes
userSchema.index({ role: 1, status: 1 });
userSchema.index({ "sellerApplication.status": 1 });
userSchema.index({ createdAt: -1 });

export const User =
    mongoose.models.User || mongoose.model<IUser>("User", userSchema);
