import crypto from "node:crypto";
import path from "node:path";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import { AppError } from "../middlewares/errorHandler";

let supabaseAdminClient: SupabaseClient | null = null;

const getSupabaseClient = (): SupabaseClient => {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
        throw new AppError(
            500,
            "Supabase storage is not configured on the server. Please check environment variables."
        );
    }

    if (!supabaseAdminClient) {
        supabaseAdminClient = createClient(
            env.SUPABASE_URL,
            env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false,
                },
            }
        );
    }

    return supabaseAdminClient;
};

const getPrivateBucketName = (): string => {
    const bucket = env.SUPABASE_BUCKET;
    if (!bucket) {
        throw new AppError(500, "Supabase storage bucket name is not configured.");
    }
    return bucket;
};

const sanitizeFileName = (originalName: string): string => {
    const ext = path.extname(originalName).toLowerCase();
    const baseName = path
        .basename(originalName, ext)
        .replace(/[^a-zA-Z0-9-_]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);

    return `${baseName || "digital-asset"}${ext}`;
};

export interface UploadedAssetResult {
    storagePath: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
}

const uploadPrivateAsset = async (
    file: Express.Multer.File,
    sellerId: string
): Promise<UploadedAssetResult> => {
    const supabase = getSupabaseClient();
    const bucket = getPrivateBucketName();

    const safeName = sanitizeFileName(file.originalname);
    const uniquePrefix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const storagePath = `products/${sellerId}/${uniquePrefix}-${safeName}`;

    const { error } = await supabase.storage
        .from(bucket)
        .upload(storagePath, file.buffer, {
            contentType: file.mimetype || "application/octet-stream",
            upsert: false,
        });

    if (error) {
        throw new AppError(
            502,
            `Failed to upload digital asset to private storage: ${error.message}`
        );
    }

    return {
        storagePath,
        fileName: safeName,
        fileSize: file.size,
        mimeType: file.mimetype || "application/octet-stream",
    };
};

/**
 * ভেরিফাইড বায়ারের জন্য স্বল্পমেয়াদি (ডিফল্ট ৫ মিনিট) Signed Download URL তৈরি করে
 */
const createSignedDownloadUrl = async (
    storagePath: string,
    downloadFileName?: string,
    expiresInSeconds = 300
): Promise<{ signedUrl: string; expiresInSeconds: number }> => {
    const supabase = getSupabaseClient();
    const bucket = getPrivateBucketName();

    const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(storagePath, expiresInSeconds, {
            download: downloadFileName || true,
        });

    if (error || !data?.signedUrl) {
        throw new AppError(
            502,
            `Failed to generate secure download link: ${error?.message || "Unknown storage error"}`
        );
    }

    return {
        signedUrl: data.signedUrl,
        expiresInSeconds,
    };
};

const deletePrivateAsset = async (storagePath: string): Promise<void> => {
    if (!storagePath) return;

    try {
        const supabase = getSupabaseClient();
        const bucket = getPrivateBucketName();
        await supabase.storage.from(bucket).remove([storagePath]);
    } catch (error) {
        // স্টোরেজ ক্লিনআপ ফেইল করলে মেইন রিকোয়েস্ট ক্র্যাশ না করে লগ রাখব
        console.error("⚠️ Failed to delete orphaned Supabase asset:", error);
    }
};

export const StorageService = {
    uploadPrivateAsset,
    createSignedDownloadUrl,
    deletePrivateAsset,
};
