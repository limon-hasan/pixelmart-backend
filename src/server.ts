import app from "./app";
import { connectDB } from "./config/db";
import { env } from "./config/env";

const startServer = async () => {
    await connectDB();

    const server = app.listen(env.PORT, () => {
        console.log(`🚀 PixelMart server running on http://localhost:${env.PORT}`);
    });

    process.on("unhandledRejection", (reason) => {
        console.error("❌ Unhandled Rejection:", reason);
        server.close(() => process.exit(1));
    });
};

startServer();
