This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Hero media

The hero uses [Mobile Phones Under the Spotlight by Anna Shvets](https://www.pexels.com/video/mobile-phones-under-the-spotlight-6624858/),
available under the [Pexels license](https://www.pexels.com/license/). The still
image remains visible for the first three seconds before the video fades in.

## Backend API

The backend runs in Next.js Route Handlers on the Node.js runtime and uses the
MongoDB Node.js driver. Copy `.env.example` to `.env.local`, then set the
server-side values needed for your deployment:

- `MONGODB_URI`: your MongoDB Atlas connection string. Keep it server-only; do
  not use a `NEXT_PUBLIC_` prefix or commit the value.
- `MONGODB_DB`: database name (defaults to `justgadget`).
- `ADMIN_PASSWORD` and `AUTH_SECRET`: dashboard password and a random secret
  of at least 32 characters for signed HttpOnly admin sessions.
- `ADMIN_API_KEY`: optional long, random secret for trusted server-side API
  clients. Never put it in browser code.
- AI services for the assistant, tried in this order (the first that works answers):
  1. Vercel AI Gateway: no key needed on Vercel. Its free monthly credit needs a
     card on the Vercel account.
  2. `GROQ_API_KEY`: optional free key from console.groq.com, no card needed.
  3. `OPENAI_API_KEY`: optional paid key, with `OPENAI_MODEL` to choose a model.

  If none works, a built-in responder answers store questions from live data.
  Reading product photos sent by WhatsApp needs Vercel AI Gateway or OpenAI.
- `WHATSAPP_ACCESS_TOKEN`: server-only Meta WhatsApp Cloud API access token.
- `WHATSAPP_PHONE_NUMBER_ID`: the sending WhatsApp Business phone-number ID.
- `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET`: webhook verification
  token and Meta app secret used to validate signed webhook requests.
- `WHATSAPP_ADMIN_NUMBERS`: comma-separated administrator numbers in
  international digits-only format; only these senders may create listings.
- `WHATSAPP_ALERT_TO`: destination number for missing-product chat alerts and
  the legacy administrator allowlist fallback.
- `WHATSAPP_GRAPH_API_VERSION`: Graph API version (defaults to `v23.0`).
- `WHATSAPP_ALERT_TEMPLATE`: approved WhatsApp message template name.
- `WHATSAPP_ALERT_TEMPLATE_LANGUAGE`: template language code (defaults to `en_US`).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
  `CLOUDINARY_API_SECRET`: server-side Cloudinary credentials for permanent
  product image storage.
- `SITE_URL`: canonical public origin used when sending product links.
- `CRON_SECRET`: random secret used to protect the WhatsApp queue worker.

Set the same environment variables in the Vercel project settings for each
deployment environment. `src/lib/db.ts` reuses one MongoDB client per warm
runtime instance; it intentionally leaves pool and timeout settings at driver
defaults until production traffic and Atlas connection metrics justify tuning.

### WhatsApp product publishing

The Meta webhook is `GET/POST /api/whatsapp/webhook`. Configure the callback
URL as `https://<your-domain>/api/whatsapp/webhook`, enter the same
`WHATSAPP_VERIFY_TOKEN` in Meta, and subscribe to the `messages` webhook field.
Meta's signature is verified using `WHATSAPP_APP_SECRET`. Incoming messages
are durably queued in MongoDB. The webhook answers Meta first, then processes
the queue right after the response is sent.

Photos sent together become one product with up to 10 photos. WhatsApp delivers
an album as separate messages, so the worker locks the sender
(`whatsapp_locks`) and waits until no photo has arrived for 4 seconds before
it handles them as a group. Videos are only read for their caption. `PHOTOS <product name>` adds photos to a product
that is already saved, and `DONE` ends that.

On Vercel, `vercel.json` also calls `GET /api/whatsapp/process` once a day to
pick up messages that a webhook run could not finish. Keep every schedule in
`vercel.json` to once a day at most: on the Hobby plan Vercel rejects the whole
deployment otherwise. The route requires `Authorization: Bearer <CRON_SECRET>`
(Vercel supplies this header for configured cron jobs). For other hosts,
schedule a request to that endpoint with the same header. The worker retries processing up to three times
and recovers jobs left locked for over five minutes.

Send a product photo with a caption, or send product details in text. The
configured administrator number can reply `EDIT`, send corrections such as
`Price: ₦85,000`, then reply `APPROVE` to publish or `CANCEL` to discard the
listing. Products stay draft/pending until complete, and only published
products appear on `/products`. WhatsApp images are downloaded from Meta and
stored in Cloudinary; price is never inferred by the AI.

### Vendor prices and profit

Administrators enter the vendor's price. `priceWithProfit` in
`src/lib/pricing.ts` adds the profit and rounds up to a full ₦100: 50% below
₦20,000, 40% below ₦50,000, 30% below ₦150,000 and 20% from there. A percentage
from 20 to 50 can be chosen per product, in the admin editor or by replying
`PROFIT 35` on WhatsApp. `price` is always what shoppers pay; `vendorPrice`,
`vendorPriceOptions` and `profitPercent` are only returned to administrators.
Products published before this have no `vendorPrice` and keep their price until
one is entered.

The first request to a publishing API creates MongoDB indexes for the product
catalog, event queue, and conversation sessions. Ensure the MongoDB database
user can create indexes. Product documents use the existing `products`
collection; `whatsapp_events` and `whatsapp_sessions` are added for durable
queueing and workflow state.

### Public products and admin

- `GET /api/products?q=iphone&category=Phones&sort=price-asc&page=1&limit=24`
  lists published products and available categories.
- `GET /api/products/:id` retrieves a published product by ID or slug.
- `POST /api/products`, `PATCH /api/products/:id`, and
  `DELETE /api/products/:id` manage products for authenticated admins.
- `POST /api/products/:id/approve`, `/publish`, or `/reject` changes status.
- `GET /api/admin/products` and `GET /api/admin/whatsapp/status` require an
  admin session or a trusted Bearer API key.
- `/admin` is the dashboard; `/admin/whatsapp` shows integration status without
  exposing credentials.

Only product details intentionally marked public are returned by public APIs;
WhatsApp sender numbers, message IDs, and event/media IDs are not included.

### AI shopping assistant

The “Start a conversation” button opens `/assistant`. It answers
general gadget and tech questions, and takes store facts only from live data:
published products with prices and stock, delivery fees and support contacts
from admin settings, and the signed-in shopper's own recent orders (no
addresses, phone numbers or other customers' data). When no AI
service is available, a signed-in administrator sees why in the chat. Its
conversation is saved in the visitor’s browser so it is available if they
return on that same device. Chat messages are sent to the AI service in use to generate
answers; they are not stored in MongoDB.

When the assistant identifies a specifically requested item that is not in the
catalog, it attempts to alert `WHATSAPP_ALERT_TO` using Meta WhatsApp Cloud API.
Create and get Meta approval for a template named `product_request_alert` with
three body placeholders, for example:

`New product request: {{1}}. Customer message: {{2}}. Conversation reference: {{3}}.`

Set the WhatsApp environment variables above in `.env.local` for local testing
and in the hosting provider’s server-side environment settings for deployment.
The access token and OpenAI key must never be exposed in browser code or
committed. If the WhatsApp alert is not configured or Meta rejects the send,
the chat tells the visitor that the team could not be notified; it does not
claim the request was delivered.

### Device library

`src/data/devices.json` holds factory specs for about 1,260 phones and laptops.
The assistant uses it to describe, compare and suggest devices, with or without
an AI service. Each entry has a `source`. `src/lib/gadget-guides.ts` holds the
general buying and care advice.

The facts were collected in December 2026 from English Wikipedia
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), HP product
specification pages and the Dell Latitude 5510 manual. To correct or add a
device, edit its line and run the tests. The assistant says so when a model is
not in the library. Known gaps: most Infinix, all itel, vivo and realme, and
consumer laptops such as HP Pavilion, Dell Inspiron, Lenovo IdeaPad, Acer and Asus.

### Endpoints

- `GET /api/health`: checks database connectivity.
- `POST /api/assistant`: answers product questions and sends configured
  WhatsApp alerts for requested products not in the catalog.
- `GET /api/products?q=iphone&category=Premium&page=1&limit=24`: lists published
  products; supports text search, category filtering, sorting, and pagination.
- `GET /api/products/:id`: gets a published product by MongoDB ID or slug.
- `POST /api/products`: creates a product.
- `PATCH /api/products/:id`: updates a product.
- `DELETE /api/products/:id`: deletes a product.
- `GET/POST /api/whatsapp/webhook`: verifies and queues Meta webhook events.
- `GET /api/whatsapp/process`: protected scheduled queue worker.

Monitor Atlas connection counts, API latency, worker failures, and database
errors after deployment. Revisit driver pool settings only if those
measurements show a connection-capacity or queueing issue.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
