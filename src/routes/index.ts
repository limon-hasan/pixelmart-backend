import { Request, Response, Router } from "express";
import { verifyToken } from "../middlewares/auth.middleware";
import { sendResponse } from "../utils/sendResponse";

const router = Router();

// লগইন করা ইউজারের লাইভ প্রোফাইল ও রোল চেক করার প্রোটেক্টেড এন্ডপয়েন্ট
router.get("/auth/me", verifyToken, (req: Request, res: Response) => {
    return sendResponse(res, {
        statusCode: 200,
        message: "Authenticated user profile retrieved successfully",
        data: req.user,
    });
});

// ভবিষ্যতের সব ফিচার মডিউল (categories, users, products, orders...) এখানে রেজিস্টার হবে
const moduleRoutes: Array<{ path: string; route: Router }> = [];

moduleRoutes.forEach(({ path, route }) => {
    router.use(path, route);
});

export default router;
