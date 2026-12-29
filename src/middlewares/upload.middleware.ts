import path from "node:path";
import multer from "multer";
import { AppError } from "./errorHandler";

// মেমরি স্টোরেজ ব্যবহার করছি যাতে Render-এর অস্থায়ী ডিস্কে কোনো জাঙ্ক ফাইল জমে না থাকে
const memoryStorage = multer.memoryStorage();

const ALLOWED_ASSET_EXTENSIONS = new Set([
    ".zip",
    ".rar",
    ".7z",
    ".tar",
    ".gz",
    ".pdf",
    ".epub",
    ".fig",
    ".sketch",
    ".xd",
    ".psd",
    ".ai",
    ".svg",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".mp4",
    ".mp3",
    ".json",
    ".csv",
    ".md",
    ".docx",
    ".xlsx",
    ".pptx",
]);

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
    ".exe",
    ".bat",
    ".cmd",
    ".sh",
    ".msi",
    ".dll",
    ".com",
    ".scr",
    ".php",
    ".phtml",
]);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
]);

const MAX_ASSET_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const uploadDigitalAsset = multer({
    storage: memoryStorage,
    limits: {
        fileSize: MAX_ASSET_SIZE_BYTES,
        files: 1,
    },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();

        if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
            return cb(
                new AppError(
                    400,
                    `Executable file type (${ext}) is not allowed for security reasons. Please package source files in a .zip archive.`
                )
            );
        }

        if (!ALLOWED_ASSET_EXTENSIONS.has(ext)) {
            return cb(
                new AppError(
                    400,
                    `Unsupported file format (${ext || "unknown"}). Allowed formats include .zip, .pdf, .fig, .psd, .ai, .epub, .svg, and media/document archives.`
                )
            );
        }

        cb(null, true);
    },
});

export const uploadImage = multer({
    storage: memoryStorage,
    limits: {
        fileSize: MAX_IMAGE_SIZE_BYTES,
        files: 1,
    },
    fileFilter: (_req, file, cb) => {
        if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
            return cb(
                new AppError(
                    400,
                    "Invalid image format. Only JPEG, PNG, WebP, and GIF images are allowed."
                )
            );
        }
        cb(null, true);
    },
});
