import mongoose, { Document, Schema, Types } from "mongoose";

export interface ICategory extends Document {
    _id: Types.ObjectId;
    name: string;
    slug: string;
    description: string;
    icon: string;
    isActive: boolean;
    displayOrder: number;
    createdBy?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
    {
        name: {
            type: String,
            required: [true, "Category name is required"],
            unique: true,
            trim: true,
            minlength: [2, "Category name must be at least 2 characters"],
            maxlength: [60, "Category name cannot exceed 60 characters"],
        },
        slug: {
            type: String,
            required: [true, "Category slug is required"],
            unique: true,
            lowercase: true,
            trim: true,
        },
        description: {
            type: String,
            trim: true,
            maxlength: [300, "Description cannot exceed 300 characters"],
            default: "",
        },
        icon: {
            type: String,
            trim: true,
            default: "Layers", // ফ্রন্টএন্ডে Lucide icon নাম বা ইমেজ URL দুটোই সাপোর্ট করবে
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        displayOrder: {
            type: Number,
            default: 0,
            min: 0,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: "User",
        },
    },
    {
        timestamps: true,
        collection: "categories",
    }
);

// হোমপেজ ও ফিল্টার ড্রপডাউনে শুধু অ্যাক্টিভ ক্যাটাগরিগুলো অর্ডার অনুযায়ী দ্রুত লোড করার জন্য Compound Index
categorySchema.index({ isActive: 1, displayOrder: 1, name: 1 });

export const Category =
    mongoose.models.Category ||
    mongoose.model<ICategory>("Category", categorySchema);
