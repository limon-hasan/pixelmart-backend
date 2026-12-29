import mongoose from "mongoose";
import { connectDB, mongoClient } from "../config/db";
import { Category } from "../modules/categories/category.model";

const defaultCategories = [
    {
        name: "UI Kits & Design Systems",
        slug: "ui-kits-design-systems",
        description:
            "Production-ready Figma UI kits, component libraries, and modern design systems.",
        icon: "LayoutGrid",
        displayOrder: 1,
        isActive: true,
    },
    {
        name: "Web Templates & Themes",
        slug: "web-templates-themes",
        description:
            "Responsive Next.js, React, Tailwind CSS, and landing page templates.",
        icon: "Globe",
        displayOrder: 2,
        isActive: true,
    },
    {
        name: "Source Code & Boilerplates",
        slug: "source-code-boilerplates",
        description:
            "Full-stack SaaS starter kits, REST APIs, and scalable app boilerplates.",
        icon: "Code2",
        displayOrder: 3,
        isActive: true,
    },
    {
        name: "3D Assets & Illustrations",
        slug: "3d-assets-illustrations",
        description:
            "High-resolution 3D renders, vector illustrations, and motion graphics packs.",
        icon: "Box",
        displayOrder: 4,
        isActive: true,
    },
    {
        name: "Icon Packs & Fonts",
        slug: "icon-packs-fonts",
        description:
            "Custom SVG icon sets, display typefaces, and brand typography bundles.",
        icon: "Sparkles",
        displayOrder: 5,
        isActive: true,
    },
    {
        name: "E-Books & Dev Guides",
        slug: "ebooks-dev-guides",
        description:
            "In-depth engineering handbooks, system design guides, and UI/UX playbooks.",
        icon: "BookOpen",
        displayOrder: 6,
        isActive: true,
    },
    {
        name: "Notion & Productivity",
        slug: "notion-productivity",
        description:
            "Creator workspaces, freelancer CRMs, and developer project trackers.",
        icon: "FileText",
        displayOrder: 7,
        isActive: true,
    },
    {
        name: "AI Prompts & Workflows",
        slug: "ai-prompts-workflows",
        description:
            "Curated LLM prompt libraries, automation templates, and AI agent workflows.",
        icon: "Bot",
        displayOrder: 8,
        isActive: true,
    },
];

const seedCategories = async () => {
    try {
        await connectDB();

        const operations = defaultCategories.map((category) => ({
            updateOne: {
                filter: { slug: category.slug },
                update: { $setOnInsert: category },
                upsert: true,
            },
        }));

        const result = await Category.bulkWrite(operations);

        console.log(
            `✅ Category seed complete: ${result.upsertedCount} inserted, ${result.matchedCount} already existed.`
        );
    } catch (error) {
        console.error("❌ Failed to seed categories:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
        await mongoClient.close();
    }
};

seedCategories();
