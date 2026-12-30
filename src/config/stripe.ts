import Stripe from "stripe";
import { env } from "./env";
import { AppError } from "../middlewares/errorHandler";

let stripeInstance: Stripe | null = null;

export const getStripeClient = (): Stripe => {
    const secretKey = env.STRIPE_SECRET_KEY;

    if (!secretKey) {
        throw new AppError(
            500,
            "Stripe payment gateway is not configured on the server. Please check STRIPE_SECRET_KEY."
        );
    }

    if (!stripeInstance) {
        stripeInstance = new Stripe(secretKey, {
            typescript: true,
        });
    }

    return stripeInstance;
};

export const PLATFORM_COMMISSION_RATE = 0.1; // ১০% প্ল্যাটফর্ম ফি, ৯০% সেলার আর্নিংস
