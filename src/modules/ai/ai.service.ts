import { Types } from "mongoose";
import { z } from "zod";
import { GEMINI_MODEL, getGeminiClient } from "../../config/gemini";
import { AppError } from "../../middlewares/errorHandler";
import { Category } from "../categories/category.model";
import { Product } from "../products/product.model";
import {
    GenerateListingInput,
    RecommendProductsInput,
} from "./ai.validation";

interface PopulatedCatalogProduct {
    _id: Types.ObjectId;
    title: string;
    slug: string;
    shortDescription: string;
    price: number;
    discountPrice?: number | null;
    thumbnail: string;
    tags: string[];
    features: string[];
    licenseType: string;
    averageRating: number;
    totalReviews: number;
    totalSales: number;
    isFeatured: boolean;
    status?: string; // 👈 এই লাইনটি যোগ করো
    category?: {
        _id: Types.ObjectId;
        name: string;
        slug: string;
    } | null;
    seller?: {
        _id: Types.ObjectId;
        name: string;
        image?: string;
        status?: string;
        sellerApplication?: { storeName?: string };
        sellerVerification?: { status?: string };
    } | null;
}


// Gemini-র JSON আউটপুট স্ট্রিক্টভাবে ভ্যালিডেট করার জন্য Zod স্কিমা
const aiRecommendResponseSchema = z.object({
    summary: z.string().trim().min(1).max(300),
    recommendations: z.array(
        z.object({
            productId: z.string().trim(),
            matchScore: z.number().min(0).max(100).optional().default(85),
            reason: z.string().trim().min(1).max(240),
        })
    ),
});

const aiListingResponseSchema = z.object({
    shortDescription: z.string().trim().min(10).max(240),
    description: z.string().trim().min(30).max(3000),
    features: z.array(z.string().trim().min(2).max(160)).min(3).max(8),
    tags: z.array(z.string().trim().min(1).max(30)).min(3).max(8),
});

const extractJson = (rawText: string): unknown => {
    const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

    return JSON.parse(cleaned);
};

const tokenize = (text: string): string[] => {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length >= 2);
};

const formatPublicProduct = (product: PopulatedCatalogProduct) => {
    const effectivePrice =
        typeof product.discountPrice === "number"
            ? product.discountPrice
            : product.price;

    return {
        _id: product._id,
        title: product.title,
        slug: product.slug,
        shortDescription: product.shortDescription,
        price: product.price,
        discountPrice: product.discountPrice ?? null,
        effectivePrice,
        thumbnail: product.thumbnail,
        tags: product.tags,
        licenseType: product.licenseType,
        averageRating: product.averageRating,
        totalReviews: product.totalReviews,
        totalSales: product.totalSales,
        isFeatured: product.isFeatured,
        category: product.category
            ? {
                _id: product.category._id,
                name: product.category.name,
                slug: product.category.slug,
            }
            : null,
        seller: product.seller
            ? {
                _id: product.seller._id,
                name: product.seller.name,
                image: product.seller.image ?? "",
                storeName: product.seller.sellerApplication?.storeName ?? "",
                isVerified: product.seller.sellerVerification?.status === "approved",
            }
            : null,
    };
};

const scoreCandidateByKeywords = (
    product: PopulatedCatalogProduct,
    tokens: string[]
): number => {
    const titleLower = product.title.toLowerCase();
    const descLower = product.shortDescription.toLowerCase();
    const categoryLower = product.category?.name.toLowerCase() ?? "";
    const tagsLower = product.tags.map((t) => t.toLowerCase());

    let score = 0;

    for (const token of tokens) {
        if (titleLower.includes(token)) score += 12;
        if (tagsLower.some((tag) => tag.includes(token))) score += 10;
        if (categoryLower.includes(token)) score += 8;
        if (descLower.includes(token)) score += 5;
    }

    // জনপ্রিয়তা ও রেটিংয়ের হালকা বোনাস
    score += Math.min(product.averageRating * 2, 10);
    score += Math.min(product.totalSales * 0.5, 10);

    return score;
};

// ===================== 1. AI Smart Product Recommendation =====================

const recommendProducts = async (payload: RecommendProductsInput) => {
    const { query, category, maxBudget, limit } = payload;

    const filter: Record<string, unknown> = { status: "approved" };

    if (category) {
        if (Types.ObjectId.isValid(category)) {
            filter.category = new Types.ObjectId(category);
        } else {
            const matchedCategory = await Category.findOne({
                slug: category.toLowerCase(),
                isActive: true,
            })
                .select("_id")
                .lean();

            if (!matchedCategory) {
                return {
                    poweredBy: "catalog" as const,
                    summary: "No active category matched your filter.",
                    recommendations: [],
                };
            }
            filter.category = matchedCategory._id;
        }
    }

    const rawProducts = (await Product.find(filter)
        .select(
            "title slug shortDescription price discountPrice thumbnail tags features licenseType averageRating totalReviews totalSales isFeatured category seller"
        )
        .populate("category", "name slug")
        .populate(
            "seller",
            "name image status sellerApplication.storeName sellerVerification.status"
        )
        .sort({ isFeatured: -1, totalSales: -1, averageRating: -1, createdAt: -1 })
        .limit(60)
        .lean()) as unknown as PopulatedCatalogProduct[];

    // ব্লকড সেলার বাদ দিয়ে এবং বাজেট ফিল্টার অ্যাপ্লাই করে ক্যান্ডিডেট লিস্ট তৈরি
    const candidates = rawProducts.filter((product) => {
        if (!product.seller || product.seller.status === "blocked") return false;
        const effectivePrice =
            typeof product.discountPrice === "number"
                ? product.discountPrice
                : product.price;
        if (typeof maxBudget === "number" && effectivePrice > maxBudget) {
            return false;
        }
        return true;
    });

    if (candidates.length === 0) {
        return {
            poweredBy: "catalog" as const,
            summary:
                "No approved digital products currently match your selected filters or budget.",
            recommendations: [],
        };
    }

    const candidateMap = new Map<string, PopulatedCatalogProduct>(
        candidates.map((item) => [item._id.toString(), item])
    );

    // টোকেন বাঁচাতে আগে টপ ৩০টি সবচেয়ে প্রাসঙ্গিক ক্যান্ডিডেট বেছে Gemini-তে পাঠানো
    const queryTokens = tokenize(query);
    const topCandidates = [...candidates]
        .sort(
            (a, b) =>
                scoreCandidateByKeywords(b, queryTokens) -
                scoreCandidateByKeywords(a, queryTokens)
        )
        .slice(0, 30);

    const gemini = getGeminiClient();

    if (gemini) {
        try {
            const compactCatalog = topCandidates.map((item) => ({
                productId: item._id.toString(),
                title: item.title,
                category: item.category?.name ?? "Digital Asset",
                price: item.discountPrice ?? item.price,
                licenseType: item.licenseType,
                rating: item.averageRating,
                sales: item.totalSales,
                tags: item.tags.slice(0, 6),
                shortDescription: item.shortDescription,
            }));

            const prompt = [
                "You are PixelMart's AI digital marketplace shopping assistant.",
                `User request: "${query}"`,
                maxBudget ? `Maximum budget: $${maxBudget}` : "",
                `Select up to ${limit} best-matching products STRICTLY from the catalog JSON below.`,
                "NEVER invent product IDs that are not present in the catalog.",
                'Return ONLY valid JSON matching this exact shape: {"summary": string, "recommendations": [{"productId": string, "matchScore": number (60-99), "reason": string (1 concise sentence explaining why it fits the user request)}]}',
                `Catalog: ${JSON.stringify(compactCatalog)}`,
            ]
                .filter(Boolean)
                .join("\n");

            const response = await gemini.models.generateContent({
                model: GEMINI_MODEL,
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    temperature: 0.3,
                },
            });

            if (response.text) {
                const parsed = aiRecommendResponseSchema.safeParse(
                    extractJson(response.text)
                );

                if (parsed.success) {
                    // Grounding Check: শুধুই আসল ক্যান্ডিডেট আইডিগুলো রাখা (Anti-Hallucination)
                    const seen = new Set<string>();
                    const grounded = parsed.data.recommendations
                        .filter((rec) => {
                            if (seen.has(rec.productId)) return false;
                            if (!candidateMap.has(rec.productId)) return false;
                            seen.add(rec.productId);
                            return true;
                        })
                        .slice(0, limit)
                        .map((rec) => ({
                            matchScore: Math.round(rec.matchScore),
                            reason: rec.reason,
                            product: formatPublicProduct(candidateMap.get(rec.productId)!),
                        }));

                    if (grounded.length > 0) {
                        return {
                            poweredBy: "gemini" as const,
                            summary: parsed.data.summary,
                            recommendations: grounded,
                        };
                    }
                }
            }
        } catch (error) {
            console.error(
                "⚠️ Gemini recommendProducts failed, switching to fallback engine:",
                error
            );
        }
    }

    // Graceful Deterministic Fallback
    const fallbackItems = topCandidates.slice(0, limit).map((item, idx) => {
        const rawScore = scoreCandidateByKeywords(item, queryTokens);
        const normalizedScore = Math.max(
            68,
            Math.min(96, Math.round(72 + rawScore * 0.6 - idx * 2))
        );

        return {
            matchScore: normalizedScore,
            reason: `Strong match in ${item.category?.name ?? "this category"} with ${item.averageRating > 0 ? `${item.averageRating}★ rating` : "curated features"} at $${item.discountPrice ?? item.price}.`,
            product: formatPublicProduct(item),
        };
    });

    return {
        poweredBy: "fallback" as const,
        summary: `Showing top ${fallbackItems.length} curated digital products matching "${query}".`,
        recommendations: fallbackItems,
    };
};

// ===================== 2. AI Similar & Complementary Products =====================

const getSimilarProducts = async (productId: string, limit: number) => {
    const target = (await Product.findById(productId)
        .select("title shortDescription tags category price discountPrice status")
        .populate("category", "name slug")
        .lean()) as unknown as PopulatedCatalogProduct | null;

    if (!target || target.status !== "approved") {
        throw new AppError(404, "Product not found or unavailable.");
    }

    const rawPool = (await Product.find({
        _id: { $ne: target._id },
        status: "approved",
    })
        .select(
            "title slug shortDescription price discountPrice thumbnail tags features licenseType averageRating totalReviews totalSales isFeatured category seller"
        )
        .populate("category", "name slug")
        .populate(
            "seller",
            "name image status sellerApplication.storeName sellerVerification.status"
        )
        .sort({ totalSales: -1, averageRating: -1 })
        .limit(40)
        .lean()) as unknown as PopulatedCatalogProduct[];

    const pool = rawPool.filter(
        (item) => item.seller && item.seller.status !== "blocked"
    );

    if (pool.length === 0) {
        return {
            poweredBy: "catalog" as const,
            recommendations: [],
        };
    }

    const targetCategoryId = target.category?._id?.toString();
    const targetTokens = new Set([
        ...tokenize(target.title),
        ...target.tags.map((t) => t.toLowerCase()),
    ]);

    const rankedPool = [...pool].sort((a, b) => {
        const score = (p: PopulatedCatalogProduct) => {
            let s = 0;
            if (targetCategoryId && p.category?._id?.toString() === targetCategoryId) {
                s += 15;
            }
            for (const tag of p.tags) {
                if (targetTokens.has(tag.toLowerCase())) s += 8;
            }
            s += p.averageRating * 2;
            return s;
        };
        return score(b) - score(a);
    });

    const poolMap = new Map(pool.map((item) => [item._id.toString(), item]));
    const shortlist = rankedPool.slice(0, 20);
    const gemini = getGeminiClient();

    if (gemini) {
        try {
            const prompt = [
                "You are a digital marketplace recommendation engine.",
                `Target product: ${JSON.stringify({
                    title: target.title,
                    category: target.category?.name ?? "",
                    tags: target.tags,
                    shortDescription: target.shortDescription,
                })}`,
                `Pick up to ${limit} similar or complementary products strictly from this candidate list.`,
                'Return ONLY valid JSON: {"summary": string, "recommendations": [{"productId": string, "matchScore": number, "reason": string}]}',
                `Candidates: ${JSON.stringify(
                    shortlist.map((c) => ({
                        productId: c._id.toString(),
                        title: c.title,
                        category: c.category?.name ?? "",
                        tags: c.tags.slice(0, 5),
                        price: c.discountPrice ?? c.price,
                        shortDescription: c.shortDescription,
                    }))
                )}`,
            ].join("\n");

            const response = await gemini.models.generateContent({
                model: GEMINI_MODEL,
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    temperature: 0.3,
                },
            });

            if (response.text) {
                const parsed = aiRecommendResponseSchema.safeParse(
                    extractJson(response.text)
                );

                if (parsed.success) {
                    const seen = new Set<string>();
                    const grounded = parsed.data.recommendations
                        .filter((rec) => {
                            if (seen.has(rec.productId) || !poolMap.has(rec.productId)) {
                                return false;
                            }
                            seen.add(rec.productId);
                            return true;
                        })
                        .slice(0, limit)
                        .map((rec) => ({
                            matchScore: Math.round(rec.matchScore),
                            reason: rec.reason,
                            product: formatPublicProduct(poolMap.get(rec.productId)!),
                        }));

                    if (grounded.length > 0) {
                        return {
                            poweredBy: "gemini" as const,
                            recommendations: grounded,
                        };
                    }
                }
            }
        } catch (error) {
            console.error(
                "⚠️ Gemini getSimilarProducts failed, using fallback:",
                error
            );
        }
    }

    return {
        poweredBy: "fallback" as const,
        recommendations: shortlist.slice(0, limit).map((item, idx) => ({
            matchScore: Math.max(70, 92 - idx * 4),
            reason:
                item.category?._id?.toString() === targetCategoryId
                    ? `Popular alternative in ${item.category?.name ?? "the same category"}.`
                    : `Complements "${target.title}" for a faster workflow.`,
            product: formatPublicProduct(item),
        })),
    };
};

// ===================== 3. Seller AI Listing Copilot =====================

const generateListingCopy = async (payload: GenerateListingInput) => {
    const gemini = getGeminiClient();

    if (gemini) {
        try {
            const prompt = [
                "You are an expert conversion copywriter for PixelMart, a premium digital products marketplace.",
                `Product Title: ${payload.title}`,
                `Category: ${payload.categoryName}`,
                `Target Audience: ${payload.targetAudience}`,
                `Creator Notes: ${payload.rawNotes}`,
                "Generate compelling, honest, clean marketplace copy without hype or fake metrics.",
                'Return ONLY valid JSON: {"shortDescription": string (60-200 chars), "description": string (2-3 crisp paragraphs, max 1500 chars), "features": string[] (5-6 concise bullet points), "tags": string[] (5-7 lowercase single/two-word SEO tags)}',
            ].join("\n");

            const response = await gemini.models.generateContent({
                model: GEMINI_MODEL,
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    temperature: 0.6,
                },
            });

            if (response.text) {
                const parsed = aiListingResponseSchema.safeParse(
                    extractJson(response.text)
                );
                if (parsed.success) {
                    return {
                        poweredBy: "gemini" as const,
                        ...parsed.data,
                        tags: parsed.data.tags.map((t) => t.toLowerCase()),
                    };
                }
            }
        } catch (error) {
            console.error(
                "⚠️ Gemini generateListingCopy failed, using fallback:",
                error
            );
        }
    }

    // Fallback Template Copy
    const derivedTags = Array.from(
        new Set([
            ...tokenize(payload.title).slice(0, 3),
            ...tokenize(payload.categoryName).slice(0, 2),
            "digital-asset",
        ])
    ).slice(0, 6);

    return {
        poweredBy: "fallback" as const,
        shortDescription: `${payload.title} — a ready-to-use ${payload.categoryName.toLowerCase()} built for ${payload.targetAudience}.`.slice(
            0,
            240
        ),
        description: `${payload.title} is crafted for ${payload.targetAudience} who want to ship faster without starting from scratch.\n\nOverview:\n${payload.rawNotes}\n\nIncludes clean organization, production-ready files, and instant digital delivery upon purchase.`,
        features: [
            `Built specifically for ${payload.targetAudience}`,
            "Clean, well-structured, and easy-to-customize files",
            "Instant lifetime download access after purchase",
            "Commercial-ready workflow to save hours of setup time",
        ],
        tags: derivedTags,
    };
};

export const AiService = {
    recommendProducts,
    getSimilarProducts,
    generateListingCopy,
};
