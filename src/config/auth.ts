import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { bearer, jwt } from "better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nativeDb, mongoClient } from "./db";
import { env } from "./env";

const trustedOrigins = env.CLIENT_URL.split(",").map((url) => url.trim());
const isProduction = env.NODE_ENV === "production";

export const auth = betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,

    database: mongodbAdapter(nativeDb, {
        client: mongoClient,
    }),

    // রিকোয়ারমেন্ট অনুযায়ী Email Verification ও Forgot Password বন্ধ রাখা হয়েছে
    emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        minPasswordLength: 6,
    },

    // Google OAuth (শুধু env-এ কী থাকলেই এনাবল হবে, নাহলে ক্র্যাশ করবে না)
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            socialProviders: {
                google: {
                    clientId: env.GOOGLE_CLIENT_ID,
                    clientSecret: env.GOOGLE_CLIENT_SECRET,
                },
            },
        }
        : {}),

    // Mongoose-এর 'users' কালেকশনের সাথে মিলিয়ে modelName সেট করা হলো
    user: {
        modelName: "users",
        additionalFields: {
            role: {
                type: "string",
                required: false,
                defaultValue: "buyer",
                input: false, // ⚠️ ক্লায়েন্ট কখনোই রিকোয়েস্ট পাঠিয়ে role সেট/বদলাতে পারবে না
            },
            status: {
                type: "string",
                required: false,
                defaultValue: "active",
                input: false, // ⚠️ ইউজার নিজে account status বদলাতে পারবে না
            },
            phone: {
                type: "string",
                required: false,
                defaultValue: "",
            },
            bio: {
                type: "string",
                required: false,
                defaultValue: "",
            },
        },
    },

    session: {
        expiresIn: 60 * 60 * 24 * 7, // ৭ দিন
        updateAge: 60 * 60 * 24, // প্রতি ২৪ ঘণ্টায় সেশন রিফ্রেশ হবে
    },

    // প্রোডাকশনে Cross-Origin (Vercel -> Render) কুকি যেন ঠিকমতো কাজ করে
    advanced: {
        defaultCookieAttributes: {
            sameSite: isProduction ? "none" : "lax",
            secure: isProduction,
            httpOnly: true,
        },
    },

    // সার্ভার-সাইড পাসওয়ার্ড স্ট্রেংথ ভ্যালিডেশন (১টি বড় হাতের, ১টি ছোট হাতের, কমপক্ষে ৬ অক্ষর)
    hooks: {
        before: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/sign-up/email") {
                const body = ctx.body as { password?: string } | undefined;
                const password = body?.password || "";
                const hasUpper = /[A-Z]/.test(password);
                const hasLower = /[a-z]/.test(password);

                if (password.length < 6 || !hasUpper || !hasLower) {
                    throw new APIError("BAD_REQUEST", {
                        message:
                            "Password must be at least 6 characters and include at least one uppercase and one lowercase letter.",
                    });
                }
            }
        }),
    },

    // Bearer Token + JWT Plugin (Challenge 4 & Cross-Origin Reload Safety)
    plugins: [
        bearer(),
        jwt({
            jwt: {
                expirationTime: "7d",
                definePayload: ({ user }) => ({
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: (user as Record<string, unknown>).role || "buyer",
                }),
            },
        }),
    ],
});

export type AuthInstance = typeof auth;
