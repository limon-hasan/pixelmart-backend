import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import { env } from "./env";

// Native MongoDB Client (Better Auth-এর MongoDB Adapter-এর জন্য)
export const mongoClient = new MongoClient(env.MONGODB_URI);
export const nativeDb = mongoClient.db();

let isConnected = false;

export const connectDB = async (): Promise<void> => {
    if (isConnected && mongoose.connection.readyState === 1) {
        return;
    }

    try {
        await Promise.all([
            mongoose.connect(env.MONGODB_URI, {
                maxPoolSize: 10,
                serverSelectionTimeoutMS: 10000,
            }),
            mongoClient.connect(),
        ]);

        isConnected = true;
        console.log("✅ MongoDB connected (Mongoose + Better Auth Native Client)");
    } catch (error) {
        console.error("❌ MongoDB connection failed:", error);
        process.exit(1);
    }
};
