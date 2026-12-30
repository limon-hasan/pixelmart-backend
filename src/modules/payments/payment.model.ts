import mongoose, { Document, Schema, Types } from "mongoose";

export type PaymentAuditStatus = "succeeded" | "failed" | "refunded";

export interface IPayment extends Document {
    _id: Types.ObjectId;
    order: Types.ObjectId;
    orderNumber: string;
    buyer: Types.ObjectId;
    seller: Types.ObjectId;
    product: Types.ObjectId;
    amount: number;
    platformFee: number;
    sellerEarnings: number;
    currency: string;
    provider: "stripe";
    stripeSessionId: string;
    transactionId: string;
    status: PaymentAuditStatus;
    paymentMethod: string;
    customerEmail?: string;
    paidAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
    {
        order: {
            type: Schema.Types.ObjectId,
            ref: "Order",
            required: true,
        },
        orderNumber: {
            type: String,
            required: true,
            trim: true,
        },
        buyer: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        seller: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        product: {
            type: Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        amount: {
            type: Number,
            required: true,
            min: 0,
        },
        platformFee: {
            type: Number,
            required: true,
            min: 0,
        },
        sellerEarnings: {
            type: Number,
            required: true,
            min: 0,
        },
        currency: {
            type: String,
            lowercase: true,
            trim: true,
            default: "usd",
        },
        provider: {
            type: String,
            enum: ["stripe"],
            default: "stripe",
        },
        stripeSessionId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        transactionId: {
            type: String,
            required: true,
            trim: true,
        },
        status: {
            type: String,
            enum: ["succeeded", "failed", "refunded"],
            default: "succeeded",
        },
        paymentMethod: {
            type: String,
            trim: true,
            default: "card",
        },
        customerEmail: {
            type: String,
            lowercase: true,
            trim: true,
            default: "",
        },
        paidAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
        collection: "payments",
    }
);

paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ buyer: 1, createdAt: -1 });
paymentSchema.index({ seller: 1, status: 1, createdAt: -1 });
paymentSchema.index({ transactionId: 1 });

export const Payment =
    mongoose.models.Payment || mongoose.model<IPayment>("Payment", paymentSchema);
