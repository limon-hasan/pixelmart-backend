import mongoose from "mongoose";
import app from "./app";
import { connectDB } from "./config/db";
import { env } from "./config/env";

const HOST = "0.0.0.0";

const startServer = async () => {
    await connectDB();

    const server = app.listen(env.PORT, HOST, () => {
        console.log(
            `🚀 PixelMart server running on http://${HOST}:${env.PORT} [${env.NODE_ENV}]`
        );
    });

    const gracefulShutdown = (signal: string) => {
        console.log(`⚠️ ${signal} received. Shutting down gracefully...`);
        server.close(async () => {
            await mongoose.disconnect().catch(() => undefined);
            console.log("🔌 Server and MongoDB connections closed.");
            process.exit(0);
        });
    };

    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    process.on("unhandledRejection", (reason) => {
        console.error("❌ Unhandled Rejection:", reason);
        server.close(async () => {
            await mongoose.disconnect().catch(() => undefined);
            process.exit(1);
        });
    });
};

process.on("uncaughtException", (error) => {
    console.error("❌ Uncaught Exception:", error);
    process.exit(1);
});

startServer().catch((error) => {
    console.error("❌ Failed to start PixelMart server:", error);
    process.exit(1);
});
