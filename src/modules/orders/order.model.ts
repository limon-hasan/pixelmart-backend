import mongoose, { Document, Schema, Types } from "mongoose";

export type OrderPaymentStatus =
    | "pending"
    | "paid"
    | "failed"
    | "expired"
    | "refunded";

export interface IProductSnapshot {
    title: string;
    slug: string;
    thumbnail: string;
    price: number;
    licenseType: "standard" | "extended" | "commercial";
    version: string;
}

export interface IOrder extends Document {
    _id: Types.ObjectId;
    orderNumber: string;
    buyer: Types.ObjectId;
    seller: Types.ObjectId;
    product: Types.ObjectId;
    productSnapshot: IProductSnapshot;
    amount: number;
    platformFee: number;
    sellerEarnings: number;
    currency: string;
    paymentStatus: OrderPaymentStatus;
    stripeSessionId: string;
    stripePaymentIntentId?: string;
    downloadCount: number;
    lastDownloadedAt?: Date;
    paidAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const productSnapshotSchema = new Schema<IProductSnapshot>(
    {
        title: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true },
        thumbnail: { type: String, required: true, trim: true },
        price: { type: Number, required: true, min: 0 },
        licenseType: {
            type: String,
            enum: ["standard", "extended", "commercial"],
            required: true,
        },
        version: { type: String, required: true, trim: true },
    },
    { _id: false }
);

const orderSchema = new Schema<IOrder>(
    {
        orderNumber: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        buyer: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Buyer reference is required"],
        },
        seller: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Seller reference is required"],
        },
        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            required: [true, "Product reference is required"],
        },
        productSnapshot: {
            type: productSnapshotSchema,
            required: true,
        },
        amount: {
            type: Number,
            required: true,
            min: [0, "Order amount cannot be negative"],
        },
        platformFee: {
            type: Number,
            required: true,
            min: [0, "Platform fee cannot be negative"],
        },
        sellerEarnings: {
            type: Number,
            required: true,
            min: [0, "Seller earnings cannot be negative"],
        },
        currency: {
            type: String,
            lowercase: true,
            trim: true,
            default: "usd",
        },
        paymentStatus: {
            type: String,
            enum: ["pending", "paid", "failed", "expired", "refunded"],
            default: "pending",
        },
        stripeSessionId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        stripePaymentIntentId: {
            type: String,
            trim: true,
            default: "",
        },
        downloadCount: {
            type: Number,
            default: 0,
            min: 0,
        },
        lastDownloadedAt: {
            type: Date,
        },
        paidAt: {
            type: Date,
        },
    },
    {
        timestamps: true,
        collection: "orders",
    }
);

orderSchema.index({ buyer: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ seller: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ buyer: 1, product: 1, paymentStatus: 1 });
orderSchema.index({ paymentStatus: 1, paidAt: -1 });

export const Order =
    mongoose.models.Order || mongoose.model<IOrder>("Order", orderSchema);
