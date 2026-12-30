# PixelMart Server — Digital Marketplace Backend API

Production-grade REST API for **PixelMart**, a role-based digital marketplace built with TypeScript, Node.js, Express, MongoDB (Mongoose), Better Auth, Stripe, Supabase Private Storage, and Google Gemini AI.

## Core Features

- **Authentication & RBAC:** Better Auth integration (`/api/auth/*`) with Bearer token/cookie support and role guards for `buyer`, `seller`, and `admin`.
- **Layered Modular Architecture:** Clean separation across `route -> validation (Zod) -> controller -> service -> model`.
- **Marketplace Catalog & Moderation:** Seller product CRUD with multipart asset uploads, rollback compensation on DB failure, public search/filter/sort/pagination (`$facet` aggregation), and admin approval/featured controls.
- **Stripe Payments & Secure Delivery:** Server-calculated pricing, Stripe Checkout sessions, raw-body webhook signature verification, atomic & idempotent order finalization, payment audit logging, and 5-minute Supabase signed download URLs.
- **Verified Buyer Reviews:** Purchase-gated reviews enforced by MongoDB compound unique indexes, seller replies, and automatic `averageRating` / `totalReviews` synchronization.
- **Role-Based Analytics:** Buyer, Seller, and Admin dashboard KPIs and zero-filled monthly time-series aggregations ready for charting.
- **Gemini AI Assistant:** Catalog-grounded product recommendations, similar/complementary asset suggestions, and seller listing copy generation with Zod validation and keyword fallback.

## Tech Stack

- **Runtime & Framework:** Node.js, Express, TypeScript
- **Database:** MongoDB Atlas & Mongoose
- **Auth:** Better Auth
- **Validation & Security:** Zod, Helmet, CORS, Cookie Parser, Morgan
- **Payments:** Stripe Checkout & Webhooks
- **Storage:** Supabase Private Storage (signed URLs) + Multer
- **AI:** Google Gemini (`@google/genai`, `gemini-2.5-flash`)

## Project Structure

```text
src/
├── config/          # env, db, auth, stripe, supabase, gemini
├── middlewares/     # auth, upload, validateRequest, errorHandler
├── modules/
│   ├── ai/          # Gemini recommendations, similar picks, listing copilot
│   ├── analytics/   # Buyer, Seller, Admin dashboard aggregations
│   ├── categories/  # Category management
│   ├── orders/      # Stripe checkout, verification, webhook, downloads
│   ├── payments/    # Seller earnings & admin payment audit logs
│   ├── products/    # Product CRUD, public explore, admin moderation
│   ├── reviews/     # Verified buyer reviews & rating recalculation
│   ├── sellers/     # Seller onboarding & verification
│   └── users/       # Profiles, wishlists, admin user controls
├── routes/          # Central /api/v1 module route registry
├── scripts/         # Database seed & utility scripts
├── utils/           # Response formatter & helpers
├── app.ts           # Express app, security, Better Auth & Stripe raw webhook
└── server.ts        # Database connection & server bootstrap
```

## Setup & Local Development

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your credentials (`MONGODB_URI`, `BETTER_AUTH_SECRET`, Stripe keys, Supabase service key, and optional `GEMINI_API_KEY`).

3. **Run development server**
   ```bash
   npm run dev
   ```

4. **Type-check & production build**
   ```bash
   npx tsc --noEmit
   npm run build
   npm start
   ```

5. **Seed sample catalog data (optional)**
   Ensure you have a `seed` script in `package.json` (e.g., `"seed": "tsx src/scripts/seed.ts"` matching your local TS runner), then run:
   ```bash
   npm run seed
   ```

## API Overview

### Health & Auth
- `GET /` — API server status
- `GET /api/health` — Health check & active environment
- `ALL /api/auth/*` — Better Auth endpoints
- `GET /api/v1/auth/me` — Live authenticated user profile

### Mounted Feature Modules
- `/api/v1/categories` — Category management
- `/api/v1/users` — User profile, wishlist & admin user controls
- `/api/v1/sellers` — Seller onboarding & verification

### Products (`/api/v1/products`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Explore approved products (search, category, price, rating, sort, pagination) |
| `GET` | `/:identifier` | Public (Optional Auth) | Product details by ID or slug with viewer context & related picks |
| `GET` | `/seller/me` | Seller | List own products with status filter & search |
| `GET` | `/seller/me/:id` | Seller | Retrieve single owned product |
| `POST` | `/` | Seller | Create product (`multipart/form-data`, file field: `asset`) |
| `PATCH` | `/:id` | Seller | Update product metadata and/or replace digital asset |
| `DELETE` | `/:id` | Seller | Delete product (blocked if paid orders exist) |
| `GET` | `/admin/all` | Admin | Product moderation queue with status summary |
| `PATCH` | `/admin/:id/moderate` | Admin | Approve or reject product (with rejection reason) |
| `PATCH` | `/admin/:id/featured` | Admin | Toggle featured flag on approved products |

### Orders & Payments (`/api/v1/orders`, `/api/v1/payments`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/orders/webhook` | Stripe Signature | Raw-body webhook listener (`checkout.session.completed`, `expired`, `async_payment_failed`) |
| `POST` | `/orders/checkout-session` | Auth | Create Stripe Checkout session |
| `POST` | `/orders/verify-session` | Auth | Idempotently verify paid session & finalize order |
| `GET` | `/orders/my-orders` | Auth | Buyer purchase history |
| `GET` | `/orders/seller/me` | Seller | Seller sales orders |
| `GET` | `/orders/admin/all` | Admin | All platform orders |
| `GET` | `/orders/:id/download` | Buyer (Owner) | Generate 5-minute Supabase signed download URL |
| `GET` | `/orders/:id` | Buyer/Seller/Admin | Single order invoice details |
| `GET` | `/payments/seller/me` | Seller | Seller earnings summary & transaction logs |
| `GET` | `/payments` | Admin | Platform payment audit logs & revenue totals |
| `GET` | `/payments/:id` | Admin | Single payment transaction details |

### Reviews (`/api/v1/reviews`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/product/:productId` | Public | Product reviews with rating breakdown |
| `GET` | `/me` | Auth | Current buyer's submitted reviews |
| `POST` | `/` | Verified Buyer | Submit review (paid order required) |
| `PATCH` | `/:id` | Author | Update own review |
| `PATCH` | `/:id/reply` | Seller | Add seller reply to a product review |
| `DELETE` | `/:id` | Author / Admin | Delete review & recalculate rating |

### Analytics (`/api/v1/analytics`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/buyer?months=6` | Auth | Buyer KPIs, monthly spend series & category breakdown |
| `GET` | `/seller?months=6` | Seller | Seller revenue, net earnings, top products & monthly series |
| `GET` | `/admin?months=6` | Admin | Platform revenue, user growth, top sellers & pending queues |

### AI Assistant (`/api/v1/ai`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/recommend` | Public | Natural-language catalog-grounded product recommendations |
| `GET` | `/similar/:productId` | Public | Similar or complementary digital assets |
| `POST` | `/generate-listing` | Seller | Generate short description, full copy, features & SEO tags |

## Production Notes

- Mount `/api/v1/orders/webhook` with `express.raw({ type: "application/json" })` before `express.json()`.
- Set `CLIENT_URL` to your deployed frontend origin(s) (comma-separated supported) and `BETTER_AUTH_URL` to your deployed backend URL.
- In production environments, keep Supabase Storage bucket private so digital assets are only accessible via verified 5-minute signed URLs.
