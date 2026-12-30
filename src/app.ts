import express, { Application, NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env";
import { auth } from "./config/auth";
import { OrderController } from "./modules/orders/order.controller";
import router from "./routes";
import { globalErrorHandler, notFoundHandler } from "./middlewares/errorHandler";

const app: Application = express();

// Render বা Vercel-এর রিভার্স প্রক্সির পেছনে Secure Cookie ঠিকমতো কাজ করার জন্য
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// CORS Configuration (set-auth-token হেডার এক্সপোজ করা হয়েছে যাতে ফ্রন্টএন্ড Bearer টোকেন পড়তে পারে)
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
        exposedHeaders: ["set-auth-token"],
    })
);

if (env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
}

// Better Auth Handler (অবশ্যই express.json()-এর আগে থাকতে হবে!)
const authHandler = toNodeHandler(auth);
app.all("/api/auth/*", (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(authHandler(req, res)).catch(next);
});

// Stripe Webhook Handler (Signature verify করতে Raw Buffer লাগে, তাই express.json()-এর আগে মাউন্ট করা হলো)
app.post(
    "/api/v1/orders/webhook",
    express.raw({ type: "application/json" }),
    OrderController.handleStripeWebhook
);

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

// Versioned Application API Routes
app.use("/api/v1", router);

// 404 & Global Error Middlewares (সব রাউটের একদম শেষে থাকতে হবে)
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
