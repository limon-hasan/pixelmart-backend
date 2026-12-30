import { Request, Response, Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware";
import { aiRoutes } from "../modules/ai/ai.route";
import { analyticsRoutes } from "../modules/analytics/analytics.route";
import { categoryRoutes } from "../modules/categories/category.route";
import { orderRoutes } from "../modules/orders/order.route";
import { paymentRoutes } from "../modules/payments/payment.route";
import { productRoutes } from "../modules/products/product.route";
import { reviewRoutes } from "../modules/reviews/review.route";
import { sellerRoutes } from "../modules/sellers/seller.route";
import { userRoutes } from "../modules/users/user.route";
import { sendResponse } from "../utils/sendResponse";

const router = Router();

// লগইন করা ইউজারের লাইভ প্রোফাইল ও রোল চেক করার প্রোটেক্টেড এন্ডপয়েন্ট
router.get("/auth/me", verifyToken, (req: Request, res: Response) => {
    return sendResponse(res, {
        statusCode: 200,
        message: "Authenticated user profile retrieved successfully",
        data: req.user,
    });
});

// ফিচার মডিউল রাউট রেজিস্ট্রি
const moduleRoutes: Array<{ path: string; route: Router }> = [
    {
        path: "/categories",
        route: categoryRoutes,
    },
    {
        path: "/users",
        route: userRoutes,
    },
    {
        path: "/sellers",
        route: sellerRoutes,
    },
    {
        path: "/products",
        route: productRoutes,
    },
    {
        path: "/orders",
        route: orderRoutes,
    },
    {
        path: "/payments",
        route: paymentRoutes,
    },
    {
        path: "/reviews",
        route: reviewRoutes,
    },
    {
        path: "/analytics",
        route: analyticsRoutes,
    },
    {
        path: "/ai",
        route: aiRoutes,
    },
];

moduleRoutes.forEach(({ path, route }) => {
    router.use(path, route);
});

export default router;
