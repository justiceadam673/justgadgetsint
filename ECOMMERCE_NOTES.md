# JUSTGadget e-commerce upgrade — notes

## What was added
- **Customer accounts** (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/account/*`): scrypt password hashing, DB-backed revocable sessions in an HttpOnly cookie, Origin/Host CSRF check on every mutation, per-IP and per-account rate limits, roles `CUSTOMER`/`ADMIN`.
- **Cart** (`/cart`): guest and account carts stored server-side; guest cart merges on sign-in; prices are always recomputed on the server.
- **Checkout + orders** (`/checkout`): one `createOrder()` service shared by the website and WhatsApp; idempotency key prevents duplicate orders; stock is reserved atomically (conditional `$inc`, no oversell) and released on cancel/expiry.
- **Paystack**: `POST /api/payments/initialize`, `GET /api/payments/verify/[reference]`, `POST /api/payments/webhook` (HMAC-SHA512 signature, idempotent, amount/currency checked against the order, always re-verified with Paystack). Unpaid orders expire via `/api/cron/expire-orders` (re-verifies first).
- **WhatsApp customer shopping**: non-admin senders go to `lib/whatsapp-customer.ts` (search → ADD → CHECKOUT → CONFIRM → Paystack link). It has no access to product creation/approval. Admin numbers keep the existing publishing flow unchanged.
- **Admin**: `/admin` dashboard, `/admin/products` (your existing manager, extended with stock/sale/featured/image upload/unpublish), `/orders`, `/customers`, `/categories`, `/inventory`, `/payments`, `/analytics`, `/settings`, `/whatsapp`. The existing admin password login still works; users with role ADMIN also work (promotion only from the owner password session).
- **Storefront**: DB-driven landing page, catalogue with search/filter/sort/pagination, product page with reviews, related products, JSON-LD, OG/Twitter metadata, sitemap, robots.

## Rules you can tune
- Featured: admin-flagged first, topped up with best sellers. New arrivals: latest published. Best sellers: only products with real sales. Testimonials: real published reviews only (hidden if none).
- Delivery fee is ₦0 until you set it in Admin → Settings (default, per-state, free-over threshold).
- Legacy products (no inventory fields) stay purchasable and untracked until you enable "Track inventory".

## Configuration required
New variables are in `.env.example`: `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, email sending, either `SMTP_USER` + `SMTP_PASSWORD` (Gmail address + Google app password; `SMTP_HOST`/`SMTP_PORT` for another provider) or `RESEND_API_KEY` + `EMAIL_FROM` on a domain verified in Resend (`onboarding@resend.dev` only delivers to the Resend account owner), `NEXT_PUBLIC_WHATSAPP_NUMBER` (or Admin → Settings). `AUTH_SECRET` must be ≥32 chars; `CRON_SECRET` is needed for the expiry cron (in vercel.json, once a day: Vercel's Hobby plan rejects deployments with more frequent crons).
Paystack dashboard: set webhook URL to `https://<your-site>/api/payments/webhook`.
MongoDB: indexes are created automatically on first use. No transactions required: money/stock paths use single-document atomic updates and explicit states.

## Verified here
`tsc` clean, ESLint clean, `next build` succeeds, 11 unit tests pass (`npm test`). A built-server smoke test confirmed: bad/missing Paystack and WhatsApp signatures → 401; valid signature with DB down → 500 (Paystack retries); anonymous admin/customer APIs → 401; cross-site POST → 403; `/account` and `/admin` redirect to sign-in; landing page degrades gracefully with the DB offline.

## NOT verified (no MongoDB, Paystack, Meta, Cloudinary or email credentials here)
Anything needing a live database or provider: registration/login, cart→checkout→order, concurrent-stock behaviour, a real Paystack test payment and webhook confirmation, WhatsApp send/receive, Cloudinary upload, email delivery. Run the 16 scenarios in your brief on staging with Paystack **test** keys before going live.

## Known limits
- WhatsApp replies are free-form text inside Meta's 24-hour window. Updates after the window need an approved template; until configured they fail and are recorded FAILED (never reported as sent).
- Customer WhatsApp search is deterministic keyword search over the live catalogue; the website AI assistant is unchanged.
- Refunds are recorded in admin after you issue them in Paystack (Paystack refund API is not called).
- `/` and `/products` render per request; product pages cache 60s and are invalidated on publish/edit/stock change.
