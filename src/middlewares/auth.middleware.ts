import crypto from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../config/auth";
import { nativeDb } from "../config/db";
import {
    AccountStatus,
    IUser,
    User,
    UserRole,
} from "../modules/users/user.model";
import { AppError } from "./errorHandler";

export interface AuthenticatedUser {
    id: string;
    _id: Types.ObjectId;
    name: string;
    email: string;
    image?: string;
    role: UserRole;
    status: AccountStatus;
}

// Express Request অবজেক্টে req.user টাইপ যোগ করা হলো
declare global {
    namespace Express {
        interface Request {
            user?: AuthenticatedUser;
        }
    }
}

interface DecodedJwtHeader {
    alg?: string;
    kid?: string;
}

interface DecodedJwtPayload {
    sub?: string;
    id?: string;
    email?: string;
    exp?: number;
}

/**
 * Better Auth-এর jwt() প্লাগইন থেকে ইস্যু করা JWT টোকেন
 * সরাসরি MongoDB-র 'jwks' কালেকশনের Public Key দিয়ে ক্রিপ্টোগ্রাফিক্যালি ভেরিফাই করে
 */
const verifyBetterAuthJwt = async (
    token: string
): Promise<{ id?: string; email?: string }> => {
    const parts = token.split(".");
    if (parts.length !== 3) {
        throw new AppError(401, "Invalid authentication token format.");
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;

    let header: DecodedJwtHeader;
    let payload: DecodedJwtPayload;

    try {
        header = JSON.parse(
            Buffer.from(encodedHeader, "base64url").toString("utf8")
        ) as DecodedJwtHeader;
        payload = JSON.parse(
            Buffer.from(encodedPayload, "base64url").toString("utf8")
        ) as DecodedJwtPayload;
    } catch {
        throw new AppError(401, "Malformed authentication token.");
    }

    // টোকেন এক্সপায়ার্ড কি না চেক করা
    if (typeof payload.exp === "number" && Date.now() / 1000 >= payload.exp) {
        throw new AppError(401, "Authentication token has expired. Please login again.");
    }

    const jwksDocs = await nativeDb.collection("jwks").find({}).toArray();
    if (!jwksDocs.length) {
        throw new AppError(401, "Unable to verify token signature.");
    }

    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8");
    const signature = Buffer.from(encodedSignature, "base64url");

    let isValidSignature = false;

    for (const doc of jwksDocs) {
        const rawPublicKey = doc.publicKey;
        if (!rawPublicKey) continue;

        type JwkWithKid = crypto.JsonWebKeyInput["key"] & { kid?: string };
        let jwk: JwkWithKid;
        try {
            jwk =
                typeof rawPublicKey === "string"
                    ? (JSON.parse(rawPublicKey) as JwkWithKid)
                    : (rawPublicKey as JwkWithKid);
        } catch {
            continue;
        }


        const docKid = String(doc.id ?? doc._id ?? jwk.kid ?? "");
        if (header.kid && docKid && docKid !== header.kid) {
            continue;
        }

        try {
            const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });

            if (header.alg === "EdDSA") {
                isValidSignature = crypto.verify(null, signingInput, publicKey, signature);
            } else if (header.alg === "RS256") {
                isValidSignature = crypto.verify("sha256", signingInput, publicKey, signature);
            } else if (header.alg === "ES256") {
                isValidSignature = crypto.verify(
                    "sha256",
                    signingInput,
                    { key: publicKey, dsaEncoding: "ieee-p1363" },
                    signature
                );
            }

            if (isValidSignature) break;
        } catch {
            continue;
        }
    }

    if (!isValidSignature) {
        throw new AppError(401, "Invalid token signature.");
    }

    return {
        id: payload.id || payload.sub,
        email: payload.email,
    };
};

/**
 * Better Auth Session Cookie, Bearer Session Token, অথবা JWT —
 * তিনটিই ভেরিফাই করে ডেটাবেস থেকে ইউজারের লাইভ রোল ও স্ট্যাটাস লোড করে
 */
const resolveAuthenticatedUser = async (
    req: Request
): Promise<AuthenticatedUser | null> => {
    let identity: { id?: string; email?: string } | null = null;

    // ১. Better Auth Session (HTTP-only Cookie + Bearer Session Token দুটোই অটো ভেরিফাই হয়)
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (session?.user) {
            identity = {
                id: session.user.id,
                email: session.user.email,
            };
        }
    } catch {
        // সেশন না পাওয়া গেলে নিচে JWT চেক করবে
    }

    // ২. যদি Authorization: Bearer <JWT> পাঠানো হয় (৩ পার্টের JWT), তবে JWKS দিয়ে ভেরিফাই করবে
    if (!identity) {
        const authHeader = req.headers.authorization;
        if (authHeader?.startsWith("Bearer ")) {
            const token = authHeader.slice(7).trim();
            if (token.split(".").length === 3) {
                identity = await verifyBetterAuthJwt(token);
            } else {
                throw new AppError(401, "Invalid or expired bearer token.");
            }
        }
    }

    if (!identity?.id && !identity?.email) {
        return null;
    }

    // ৩. কখনোই ক্লায়েন্ট বা পুরোনো টোকেনের রোলের ওপর ভরসা না করে ডেটাবেস থেকে লাইভ ডেটা নেওয়া
    let dbUser: IUser | null = null;
    if (identity.id && Types.ObjectId.isValid(identity.id)) {
        dbUser = await User.findById(identity.id);
    }
    if (!dbUser && identity.email) {
        dbUser = await User.findOne({ email: identity.email.toLowerCase() });
    }

    if (!dbUser) {
        throw new AppError(401, "User account no longer exists.");
    }

    // ৪. Blocked ইউজারকে তাৎক্ষণিকভাবে সব প্ল্যাটফর্ম অ্যাক্টিভিটি থেকে আটকে দেওয়া
    if (dbUser.status === "blocked") {
        throw new AppError(
            403,
            "Your account has been blocked by an administrator. Please contact support."
        );
    }

    return {
        id: dbUser._id.toString(),
        _id: dbUser._id,
        name: dbUser.name,
        email: dbUser.email,
        image: dbUser.image,
        role: dbUser.role,
        status: dbUser.status,
    };
};

// ১. Strict Authentication Middleware (সব প্রোটেক্টেড রাউটের জন্য)
export const verifyToken = async (
    req: Request,
    _res: Response,
    next: NextFunction
) => {
    try {
        const user = await resolveAuthenticatedUser(req);

        if (!user) {
            return next(
                new AppError(401, "Authentication required. Please login to continue.")
            );
        }

        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};

// ২. Optional Auth Middleware (পাবলিক পেজে লগইন করা ইউজার শনাক্ত করার জন্য, না থাকলে এরর দেবে না)
export const optionalAuth = async (
    req: Request,
    _res: Response,
    next: NextFunction
) => {
    try {
        const user = await resolveAuthenticatedUser(req);
        if (user) {
            req.user = user;
        }
        next();
    } catch {
        // পাবলিক রাউটে টোকেন না থাকলে বা এক্সপায়ার্ড হলেও গেস্ট হিসেবে চলবে
        next();
    }
};

// ৩. Generic Role-Based Access Control (RBAC) Middleware
export const authorizeRoles = (...allowedRoles: UserRole[]) => {
    return (req: Request, _res: Response, next: NextFunction) => {
        if (!req.user) {
            return next(new AppError(401, "Authentication required."));
        }

        if (!allowedRoles.includes(req.user.role)) {
            return next(
                new AppError(
                    403,
                    `Access denied. Allowed role(s): ${allowedRoles.join(", ")}.`
                )
            );
        }

        next();
    };
};

// ৪. Challenge 4-এর রিকোয়ার্ড ডেডিকেটেড রোল মিডলওয়্যারগুলো
export const verifyAdmin = authorizeRoles("admin");
export const verifySeller = authorizeRoles("seller");
export const verifyBuyer = authorizeRoles("buyer");
