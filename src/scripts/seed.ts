import mongoose, { Types } from "mongoose";
import { env } from "../config/env";
import { Category } from "../modules/categories/category.model";
import { Product } from "../modules/products/product.model";
import { User } from "../modules/users/user.model";

const DEMO_CATEGORIES = [
    {
        name: "UI Kits",
        slug: "ui-kits",
        description:
            "Production-ready Figma design systems, component kits, and responsive layouts.",
        icon: "layout-grid",
        isActive: true,
    },
    {
        name: "Next.js Templates",
        slug: "nextjs-templates",
        description:
            "Full-stack SaaS boilerplates, landing pages, and App Router starter kits.",
        icon: "code-2",
        isActive: true,
    },
    {
        name: "Dashboards",
        slug: "dashboards",
        description:
            "Analytics admin panels, CRM interfaces, and multi-theme dashboard kits.",
        icon: "bar-chart-3",
        isActive: true,
    },
    {
        name: "Icons & Illustrations",
        slug: "icons-illustrations",
        description:
            "Crisp vector icon packs, 3D renders, and scalable brand illustrations.",
        icon: "sparkles",
        isActive: true,
    },
    {
        name: "Dev Tools",
        slug: "dev-tools",
        description:
            "CLI utilities, API starter kits, automation scripts, and workflow templates.",
        icon: "terminal",
        isActive: true,
    },
    {
        name: "Fonts & Typography",
        slug: "fonts-typography",
        description:
            "Display typefaces, clean UI sans-serif families, and variable font packs.",
        icon: "type",
        isActive: true,
    },
];

const DEMO_SELLERS = [
    {
        name: "Aarav Studio",
        email: "demo-seller-1@pixelmart.local",
        image:
            "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=240&q=80",
        bio: "Building scalable design systems and Next.js App Router templates for indie teams.",
        role: "seller",
        status: "active",
        emailVerified: true,
        sellerApplication: {
            storeName: "Aarav UI Labs",
            expertise: "Design Systems & React Templates",
            status: "approved",
        },
        sellerVerification: {
            status: "approved",
        },
    },
    {
        name: "Nadia Digital",
        email: "demo-seller-2@pixelmart.local",
        image:
            "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=240&q=80",
        bio: "Crafting modern vector icon libraries, dashboards, and developer productivity packs.",
        role: "seller",
        status: "active",
        emailVerified: true,
        sellerApplication: {
            storeName: "Nadia Craft Studio",
            expertise: "Icons, Dashboards & Typefaces",
            status: "approved",
        },
        sellerVerification: {
            status: "approved",
        },
    },
];

interface SeedProductDef {
    title: string;
    slug: string;
    categorySlug: string;
    sellerIndex: number;
    shortDescription: string;
    description: string;
    price: number;
    discountPrice: number | null;
    thumbnail: string;
    tags: string[];
    features: string[];
    version: string;
    licenseType: "standard" | "extended" | "commercial";
    isFeatured: boolean;
    totalSales: number;
    averageRating: number;
    totalReviews: number;
    fileName: string;
    fileSize: number;
}

const DEMO_PRODUCTS: SeedProductDef[] = [
    {
        title: "NovaSaaS Next.js 15 Boilerplate",
        slug: "novasaas-nextjs-15-boilerplate",
        categorySlug: "nextjs-templates",
        sellerIndex: 0,
        shortDescription:
            "Complete SaaS starter with App Router, Tailwind CSS, auth wiring, and pricing pages.",
        description:
            "NovaSaaS accelerates SaaS launches with clean modular architecture, dark mode tokens, responsive marketing pages, and reusable dashboard widgets built for modern TypeScript teams.",
        price: 49,
        discountPrice: 39,
        thumbnail:
            "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=900&q=80",
        tags: ["nextjs", "saas", "typescript", "tailwind", "boilerplate"],
        features: [
            "App Router architecture with strict TypeScript",
            "Responsive landing page, pricing table, and FAQ sections",
            "Reusable auth screens and dashboard shell layouts",
            "Light and dark theme tokens ready to customize",
        ],
        version: "2.1.0",
        licenseType: "commercial",
        isFeatured: true,
        totalSales: 42,
        averageRating: 4.9,
        totalReviews: 12,
        fileName: "novasaas-nextjs-boilerplate-v2.1.zip",
        fileSize: 18_420_000,
    },
    {
        title: "Pulse Admin Analytics Dashboard Kit",
        slug: "pulse-admin-analytics-dashboard-kit",
        categorySlug: "dashboards",
        sellerIndex: 1,
        shortDescription:
            "Modern React & Figma analytics dashboard with 40+ cards, tables, and chart views.",
        description:
            "Pulse ships clean data visualization patterns designed for revenue tracking, user cohorts, and operations teams. Includes organized Figma auto-layout frames and React component specs.",
        price: 39,
        discountPrice: 29,
        thumbnail:
            "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=900&q=80",
        tags: ["dashboard", "analytics", "admin", "charts", "figma"],
        features: [
            "40+ KPI cards, filter bars, and sortable table layouts",
            "Revenue, retention, and funnel chart compositions",
            "Responsive desktop, tablet, and mobile frames",
            "Clean design tokens for rapid brand theming",
        ],
        version: "1.4.0",
        licenseType: "extended",
        isFeatured: true,
        totalSales: 31,
        averageRating: 4.8,
        totalReviews: 9,
        fileName: "pulse-admin-dashboard-v1.4.zip",
        fileSize: 24_800_000,
    },
    {
        title: "FlowKit Figma Design System",
        slug: "flowkit-figma-design-system",
        categorySlug: "ui-kits",
        sellerIndex: 0,
        shortDescription:
            "Accessible multi-brand Figma UI kit with 1,200+ variants and variable tokens.",
        description:
            "FlowKit pairs structured Figma variables with WCAG-friendly contrast presets, covering forms, navigation patterns, modals, tables, and marketing blocks for product designers.",
        price: 34,
        discountPrice: null,
        thumbnail:
            "https://images.unsplash.com/photo-1561070791-2526d30994b5?w=900&q=80",
        tags: ["figma", "ui-kit", "design-system", "components"],
        features: [
            "1,200+ auto-layout components with interactive states",
            "Light/dark mode variable collections",
            "Ready-made form patterns and validation states",
            "Organized documentation page for handoff",
        ],
        version: "3.0.0",
        licenseType: "standard",
        isFeatured: true,
        totalSales: 27,
        averageRating: 4.7,
        totalReviews: 8,
        fileName: "flowkit-design-system-v3.0.fig",
        fileSize: 15_300_000,
    },
    {
        title: "Lumen Minimal Vector Icon Pack",
        slug: "lumen-minimal-vector-icon-pack",
        categorySlug: "icons-illustrations",
        sellerIndex: 1,
        shortDescription:
            "800+ crisp 24px stroke icons in SVG, React, and Figma formats.",
        description:
            "Designed on a consistent 24x24 pixel grid with balanced stroke weights, Lumen keeps web apps, mobile interfaces, and documentation visually cohesive.",
        price: 19,
        discountPrice: 14,
        thumbnail:
            "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=900&q=80",
        tags: ["icons", "svg", "vector", "react", "minimal"],
        features: [
            "800+ categorized UI, commerce, and dev icons",
            "Clean optimized SVGs with customizable stroke width",
            "Figma component library with search-friendly naming",
            "Commercial-friendly licensing across unlimited screens",
        ],
        version: "1.2.0",
        licenseType: "commercial",
        isFeatured: false,
        totalSales: 58,
        averageRating: 4.9,
        totalReviews: 15,
        fileName: "lumen-vector-icons-v1.2.zip",
        fileSize: 6_250_000,
    },
    {
        title: "ShipFast Express API Starter Pack",
        slug: "shipfast-express-api-starter-pack",
        categorySlug: "dev-tools",
        sellerIndex: 0,
        shortDescription:
            "Layered TypeScript REST API template with Zod validation, logging, and error handling.",
        description:
            "Skip repetitive backend boilerplate with a structured Express + TypeScript architecture featuring centralized error mapping, environment validation, and modular route registries.",
        price: 29,
        discountPrice: 22,
        thumbnail:
            "https://images.unsplash.com/photo-1518770660439-4636190af475?w=900&q=80",
        tags: ["nodejs", "express", "typescript", "api", "zod"],
        features: [
            "Controller, service, and validation folder convention",
            "Typed Zod environment and request validation guards",
            "Unified API response wrapper and global error handler",
            "Production build script and sample env manifest",
        ],
        version: "1.1.0",
        licenseType: "commercial",
        isFeatured: false,
        totalSales: 21,
        averageRating: 4.6,
        totalReviews: 5,
        fileName: "shipfast-express-starter-v1.1.zip",
        fileSize: 4_120_000,
    },
    {
        title: "Kinetix Variable Sans Font Family",
        slug: "kinetix-variable-sans-font-family",
        categorySlug: "fonts-typography",
        sellerIndex: 1,
        shortDescription:
            "Geometric grotesque variable font with 9 weights for SaaS headlines and crisp UI body text.",
        description:
            "Kinetix delivers high legibility at small dashboard sizes alongside expressive display presence for hero headlines. Supplied in WOFF2, OTF, and TTF formats.",
        price: 24,
        discountPrice: null,
        thumbnail:
            "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=900&q=80",
        tags: ["font", "typography", "variable-font", "sans-serif", "ui"],
        features: [
            "9 weights from Thin to Black plus matching italics",
            "Variable font axis for smooth optical scaling",
            "WOFF2 webfont kit and desktop OTF/TTF files",
            "Extended Latin character set with tabular numerals",
        ],
        version: "1.0.0",
        licenseType: "standard",
        isFeatured: false,
        totalSales: 17,
        averageRating: 4.5,
        totalReviews: 4,
        fileName: "kinetix-sans-family-v1.0.zip",
        fileSize: 3_680_000,
    },
];

async function runSeed(): Promise<void> {
    console.log("🌱 Connecting to MongoDB...");
    await mongoose.connect(env.MONGODB_URI);

    try {
        // 1. Seed Categories (idempotent upsert by slug)
        const categoryIdBySlug = new Map<string, Types.ObjectId>();
        for (const cat of DEMO_CATEGORIES) {
            await Category.updateOne(
                { slug: cat.slug },
                { $setOnInsert: cat },
                { upsert: true }
            );
            const doc = await Category.findOne({ slug: cat.slug })
                .select("_id")
                .lean();
            if (doc?._id) {
                categoryIdBySlug.set(cat.slug, doc._id as Types.ObjectId);
            }
        }
        console.log(`✅ Categories ready: ${categoryIdBySlug.size}`);

        // 2. Seed Demo Seller Profiles (catalog display profiles only; sign up real accounts via /api/auth)
        const sellerIds: Types.ObjectId[] = [];
        for (const seller of DEMO_SELLERS) {
            await User.updateOne(
                { email: seller.email },
                { $setOnInsert: seller },
                { upsert: true }
            );
            const doc = await User.findOne({ email: seller.email })
                .select("_id")
                .lean();
            if (doc?._id) {
                sellerIds.push(doc._id as Types.ObjectId);
            }
        }
        console.log(`✅ Demo sellers ready: ${sellerIds.length}`);

        // 3. Seed Approved Products (idempotent upsert by slug)
        let seededProducts = 0;
        for (const prod of DEMO_PRODUCTS) {
            const categoryId = categoryIdBySlug.get(prod.categorySlug);
            const sellerId = sellerIds[prod.sellerIndex];

            if (!categoryId || !sellerId) {
                console.warn(`⚠️ Skipping "${prod.title}" — missing category or seller.`);
                continue;
            }

            await Product.updateOne(
                { slug: prod.slug },
                {
                    $setOnInsert: {
                        title: prod.title,
                        slug: prod.slug,
                        shortDescription: prod.shortDescription,
                        description: prod.description,
                        price: prod.price,
                        discountPrice: prod.discountPrice,
                        category: categoryId,
                        seller: sellerId,
                        thumbnail: prod.thumbnail,
                        previewImages: [prod.thumbnail],
                        liveDemoUrl: "",
                        tags: prod.tags,
                        features: prod.features,
                        version: prod.version,
                        licenseType: prod.licenseType,
                        digitalAsset: {
                            storagePath: `seed/${prod.fileName}`,
                            fileName: prod.fileName,
                            fileSize: prod.fileSize,
                            mimeType: "application/zip",
                        },
                        status: "approved",
                        rejectionReason: "",
                        isFeatured: prod.isFeatured,
                        totalSales: prod.totalSales,
                        averageRating: prod.averageRating,
                        totalReviews: prod.totalReviews,
                    },
                },
                { upsert: true }
            );
            seededProducts += 1;
        }

        console.log(`✅ Demo products ready: ${seededProducts}`);
        console.log(
            "ℹ️ Note: Seeded products use placeholder Supabase storage paths (seed/...). Upload real files via seller dashboard before testing downloads."
        );
    } finally {
        await mongoose.disconnect();
        console.log("🔌 MongoDB connection closed.");
    }
}

runSeed().catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
});
