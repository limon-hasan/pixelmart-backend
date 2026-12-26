import express, { Application, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { globalErrorHandler, notFoundHandler } from "./middlewares/errorHandler";

const app: Application = express();

// Render বা Vercel-এর রিভার্স প্রক্সির পেছনে Secure Cookie ঠিকমতো কাজ করার জন্য
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// CORS Configuration (একাধিক অরিজিন কমা দিয়ে .env-এ দেওয়া যাবে, যেমন localhost + Vercel URL)
const allowedOrigins = env.CLIENT_URL.split(",").map((origin) => origin.trim());

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
            } else {
                callback(new Error(`CORS blocked for origin: ${origin}`));
            }
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

if (env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
}

// ⚠️ Step 2-এ Better Auth হ্যান্ডলার (app.all("/api/auth/*", ...))
// অবশ্যই express.json()-এর ঠিক আগেই এখানে বসবে!

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());

// Health Check Routes
app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        message: "PixelMart API Server is running",
        timestamp: new Date().toISOString(),
    });
});

app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        status: "OK",
        environment: env.NODE_ENV,
    });
});

// 404 & Global Error Middlewares (সব রাউটের একদম শেষে থাকতে হবে)
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
