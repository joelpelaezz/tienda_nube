# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Single-store e-commerce (storefront + `/admin` back office) for Tendencia Shop: Next.js 16 App Router, React 19, Drizzle ORM on PostgreSQL, NextAuth v5, Zustand cart, Tailwind 3. Deployed on Vercel with Neon and Vercel Blob. UI copy and error messages are in Rioplatense Spanish.

## Commands

```bash
docker compose up -d       # local PostgreSQL 16 on port 5434
npm run dev                # http://localhost:3090
npm run lint
npx tsc --noEmit           # type check without building

npm test                                             # all Vitest unit tests (src/**/*.test.ts)
npx vitest run src/lib/products/pricing.test.ts      # one file
npx vitest run -t "part of the test name"            # by name

npx playwright test e2e/shipping.spec.ts             # E2E; starts or reuses the dev server
```

E2E specs need a seeded local database and an admin user (`admin@tienda.com` / `admin123` by default). `shipping.spec.ts` also reads `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`.

`postgres.integration.test.ts` (payment webhook) is skipped unless `PAYMENT_AUDIT_RUN=1`, and only connects to one specific disposable Docker container.

### Database scripts

- New local database: use `npm run db:push`. `db:migrate` fails on an empty database because migration `0001` references `users`, which is only created in `0002`.
- `npm run db:seed` loads sample products. **It deletes all products, variants, images and categories first**, so never run it against a remote database.
- `npx tsx scripts/seed-admin.ts <email> <password>` creates or promotes an admin. It has an insecure default password and prints the password; local use only.
- `tsx` scripts do not load `.env.local`. Without `POSTGRES_URL` in the shell they use the local Docker database.

## Database schema and migrations

The schema is `src/drizzle/schema.ts` and migrations are in `src/drizzle/migrations`. The root `drizzle/` folder is a stale, git-ignored leftover, and the README's structure section still describes it.

Existing migrations and their journal are frozen history: do not edit or reorder them. Several were written by hand (including data backfills), and some snapshots are missing. `0022_snapshot.json` is the base for the next `db:generate`.

Empty remote databases are created by a guarded baseline runner instead of `db:migrate`. It replays corrected copies of `0000`–`0017` from `experiments/baseline-reference/`, then the real `0018`–`0022`. Read `BASELINE-CANDIDATE.md` before touching any of this:

- `npm run build` triggers `prebuild` → `scripts/baseline-preview.ts`, which writes to the database only when `VERCEL_ENV=preview` and `BASELINE_PREVIEW_APPLY=1`.
- `scripts/baseline-production.ts` is manual only. Never connect it to a build, and never persist `BASELINE_PRODUCTION_APPLY` in Vercel.
- The runner checks for an exact number of migrations and a fixed final timestamp. It also upgrades a database that is exactly one known version behind (22 → 23, `0022_order_contact`). Adding a migration means updating those constants.

`src/lib/db-config.ts` falls back to the local database only outside production and Vercel deployments; elsewhere a missing `POSTGRES_URL` throws on purpose.

## Architecture

Pages are mostly server components that query Drizzle directly. Admin mutations are server actions in an `actions.ts` next to each `src/app/admin/<section>`; API routes serve client-side fetches, webhooks and cron. Rules shared between them live in `src/lib`, and that is where most unit tests are.

### Authorization

Roles and permissions are defined once in `src/lib/permissions.ts`: `admin`, `moderator` (catalog and stock), `seller` (orders, customers, messages), `warehouse` (packing, shipping, stock) and `customer` (no access). The menu, pages, actions and routes all use those permission names.

`src/lib/auth.ts` has one guard per entry point: `requirePermission()` for server actions (throws), `assertPermission()` for API routes (returns a response) and `requirePagePermission()` for pages (redirects). `requireStaffPage()` and `assertStaffRequest()` admit the whole team, so what they show must be filtered by role. **Every admin page calls its own guard**: Next.js does not render the layout again between sections.

The middleware is only a first filter on `/admin` pages, with the role saved in the cookie. Its matcher also lists `/api/admin`, `/api/inventory` and `/api/upload`, but those requests pass straight through, so **every privileged action and route must call its own guard**, before any database access. `src/admin-authorization.test.ts` calls handlers directly with every role and fails when a page or action has no guard; add new privileged ones there. In the browser, `useCan()` only hides buttons.

`auth()` reads the role from the database on every call, so giving or taking access works at once. `getSettings()` is deliberately unguarded because the storefront uses it.

Customer accounts: the rules for sign-up and for returning to a page after login (`?callbackUrl=`, internal pages only) are in `src/lib/account.ts`. Emails are saved in lowercase and matched ignoring capitals. The sign-up limit lives in memory, so each server instance counts on its own.

Password recovery (`/recuperar` → email → `/restablecer#token=…`) keeps the hash of a one-use token in `verification_tokens`; the rules are in `src/lib/password-reset.ts`. The JWT carries a stamp of the password hash (`src/lib/password-stamp.ts`) that `src/auth/index.ts` compares on every `auth()` call, so changing a password closes the other sessions. The middleware does not check it.

The team is managed in `/admin/usuarios`. Nobody types another person's password: `inviteMember()` sends a 48-hour link to the password recovery page. Inviting an existing customer clears their password on purpose, because sign-up does not prove who owns the email. The link is only shown to the admin when the email fails, and never for an active account. Nobody can change their own access, and `changeTeam()` locks the admin rows so the store always keeps one.

Failed logins are limited per account and connection, per connection, and per account (`src/lib/login-limit.ts`). They are counted in `verification_tokens` under `login:…` identifiers (`src/lib/login-attempts.ts`), so all server instances share the count. Recovering the password clears it.

`/mis-pedidos` shows only orders whose `user_id` is the logged-in user, never by email, and answers 404 for any other. What the buyer reads and which payment button appears come from `src/lib/orders/customer-orders.ts`; `getPaymentAction()` must agree with `/api/mercadopago/create-order`.

### Money and prices

All amounts are integer cents of ARS; convert to pesos only at the edges (forms, display, Mercado Pago). Always compute prices with `getEffectivePriceCents()` in `src/lib/products/pricing.ts`, which defines the precedence between variant, offer and transfer prices. A null or zero price means "ask for the price", never free: check `isSellablePrice()`.

The payment method decides the total. `src/lib/checkout-totals.ts` holds the only rule for transfer prices, coupons and available methods; the cart, the checkout page and `createOrder` all use it. `createOrder` recalculates everything and returns `{ ok: false, error }` when the total differs from what the customer saw. The method is saved in `orders.payment_method` (null in older orders), and Mercado Pago refuses orders priced for a transfer.

Use `getStorePaymentMethods()` (`src/lib/store-payments.ts`) in the store: it leaves out the bank transfer when no alias or CBU is configured. Bank details are only shown to the buyer, on `/checkout/gracias?order=<id>`.

Inside a Drizzle `select({...})`, `${products.id}` in a `sql` subquery is written as a bare `"id"` and can match the wrong table. Use `${products}."id"`, as in `src/lib/products/has-variants.ts`.

### Stock and order lifecycle

Available stock is `stock - reservedStock`. If a product has variants, stock lives on `product_variants`; otherwise it lives on `products`. Digital products skip stock entirely.

1. `createOrder` (`src/app/checkout/actions.ts`) requires a logged-in user, recalculates prices, coupon and shipping from the database (client values are not trusted), and increases `reservedStock` in the same transaction that creates the `pending` order.
2. An order leaves `pending` through one of three paths:
   - the Mercado Pago webhook, which confirms it and turns the reservation into a sale
   - `updateOrderStatus` in `src/app/admin/ventas/actions.ts`, which sells or releases the reservation
   - `POST /api/orders/expire`, which cancels old orders and releases the reservation. Vercel Cron calls it with GET once a day (`vercel.json`; the free plan allows no more) and needs `CRON_SECRET` in Vercel. The waiting time is the `orderExpiryDays` setting (0 = never), and `getPaymentDeadline()` in `src/lib/orders/expiry.ts` gives the same limit to the buyer and to the Mercado Pago order

These three paths can race, so each one locks or atomically claims the order row, changes stock with conditional updates (`WHERE reserved_stock >= quantity`), and clears `order_items.stock_reserved`. Keep all three consistent when changing any of them. Every change to physical `stock` also adds a row to `stock_movements` (variants) or `product_stock_movements` (simple products).

Status names, badges and the admin work queues ("Por cobrar", "Por empaquetar"…) come from `src/lib/orders/status.ts`. `confirmed` means paid, and only `PAID_STATUSES` count as income.

### Mercado Pago

Checkout Pro through the Orders API (not preferences). `src/lib/mercadopago.ts` builds the order that is sent and reads the one that comes back; amounts are texts with two decimals there. `POST /api/mercadopago/create-order` returns the address to redirect the buyer to, and the return pages use the `publicSiteUrl` setting. One Mercado Pago order (`ORD…`) is one payment for the store: that ID is saved in `order_payments` and `orders.mp_payment_id`.

- Orders carry no notification address. The webhook must be set in the Mercado Pago panel, with the "Order (Mercado Pago)" event, or orders are never confirmed.
- The store hides the method until `MERCADOPAGO_ACCESS_TOKEN` and `MERCADOPAGO_WEBHOOK_SECRET` both exist. With test keys, the buyer's email must end in `@testuser.com`.

`src/app/api/mercadopago/webhook/route.ts` uses the helpers in `src/lib/payment-security.ts`. It verifies the signature, takes an advisory lock per payment, then fetches the order from the provider instead of trusting the notification body. Each payment is recorded once in `order_payments`. Anything unexpected (mismatched amount, chargeback, unknown order) goes to `payment_exceptions` for manual review and still returns 200, while transient failures return 500 so the provider retries.

### Shipping

`src/lib/shipping-rules.ts` holds the only rule for shipping prices (`quoteMethod()`), used by the checkout, `createOrder` and the preview in `/admin/envios`. With zones (`shipping_rules`), the one that covers fewer postal codes wins and `base_cost` is not used; if no zone matches, the method is not offered. `postal_prefix` holds a comma-separated list of codes, prefixes and ranges (`1425,14,1000-1499`), or is empty for the whole country.

The form saves the method and replaces all its zones in one transaction. A method with orders cannot be deleted, because orders only keep its code. There is no pickup type: `isPickup()` looks for "retiro" in the name.

`getDelivery()` (`src/lib/shipping.ts`) says how a cart can be received; `/api/shipping/quote` shows it and `createOrder` asks it again. Choosing a delivery is required as soon as the store offers one, except for digital products. "Envío gratis" of a product is honored when every physical product in the cart has it, and only on the cheapest delivery. The checkout fills in the phone and address from the last order of the logged-in account (`getLastDelivery()`).

### Store settings

Settings are string key/value rows in `settings`, mapped to the typed `StoreSettings` in `src/app/admin/configuracion/actions.ts`. To add one, extend the interface and its default in `getSettings()`; `saveSettings()` derives the snake_case key from the camelCase name. The settings pages are listed in `src/app/admin/configuracion/sections.ts`; add new ones to the menu too.

Social profiles are defined once in `src/lib/social.ts` (networks, accepted hosts, link cleanup), which both the settings page and the store use. A network without a configured profile is not shown; never add a fallback link in the code.

### Legal pages and search engines

- `/terminos` and `/privacidad` show the merchant's text or, when the setting is empty, the model in `src/lib/legal.ts`, which is built from store settings. Keep the model true when the store starts saving or sharing other data.
- `/arrepentimiento` is required by Disposición 954/2025: visible link on the first page, no login, and an identification code in the answer. Requests are saved as contact messages; `getWithdrawalCode()` in `src/lib/withdrawal.ts` tells them apart.
- `/admin/configuracion/google` saves the Analytics ID, the Search Console code (shown only on the home page) and the title and description of the home page.
- The catalog's titles, canonical addresses and `noindex` come from `getCatalogSeo()` (`src/lib/products/catalog-seo.ts`): each category is a page of its own (`/productos?categoria=…`), while filters and searches are not. Link to `/productos` without a final slash, which costs a redirect.
- Canonical addresses, `sitemap.ts` and `robots.ts` use the `publicSiteUrl` setting, so a wrong address there sends search engines to another site. Product data for Google is built in `src/lib/seo.ts`.

### Analytics

Google Analytics 4 without a library: `src/lib/analytics.ts` has the rules and the events, and `CookieBar` loads Google's script only after the visitor accepts. Never load it elsewhere, and keep `isPrivatePath()` (back office and password pages) out. Amounts are sent in pesos. `add_to_cart` is sent by the cart store. `purchase` is sent when the order is placed, except for Mercado Pago, where the thank-you page sends it once the order is paid. The model in `src/lib/legal.ts` tells about it when an ID is configured.

### Product form

Creating and editing a product share one client form, `src/components/admin/product-form/ProductForm.tsx`, and one server action, `saveProduct()` in `src/app/admin/productos/actions.ts`, which saves fields, photos, categories and variants in a single transaction. The rules both sides use (parsing, validation, variant combinations) are in `src/lib/products/product-form.ts`.

- `saveProduct()` returns errors per field instead of throwing, because Next.js hides thrown messages in production.
- With variants, the product's own price, offer and transfer price are saved as null; each variant has its own.
- Variants are matched by id and hidden (`is_visible = false`) when removed, never deleted. The stock of existing variants only changes from the inventory section.
- Renaming a product keeps its slug.

### Sharing on social networks

`/admin/productos/<id>/compartir` builds the picture and the text of a post, and the merchant publishes them by hand (TikTok does not accept tools made for one's own account). Texts, prices, formats and networks are in `src/lib/products/social-post.ts`. The picture repeats the store's product card (`draw.ts` copies the colors of `.product-card` by hand, so change both), without a buy button because a picture cannot be tapped. The picture is drawn in the browser as a JPEG, because Instagram takes no WebP, and photos are loaded through `/_next/image`: from another origin the canvas could not be exported.

### Product list

`/admin/productos` reads the whole catalog and applies the rules in `src/lib/products/listing.ts` (available stock, price range, views, search, sorting). `adjustProductPrices()` there drives both the bulk price preview and the server action.

Only visible variants count: a product whose variants are all hidden is a simple product, and checkout, availability and inventory must agree on that. Stock and bulk actions return `{ success: false, error }` / `{ ok: false, error }` for problems the admin can fix, because Next.js hides thrown messages in production.

### Images

The browser resizes product photos before uploading (`src/lib/images/prepare-image.ts`) because Vercel rejects request bodies over 4.5 MB.

`/api/upload` validates images with `sharp`, optionally converts them to WebP (a store setting), and stores them in Vercel Blob under a prefix per environment. The store logo and the payment logos are files in `public/images` (`src/lib/brand.ts`, `src/lib/payment-logos.ts`). New external image hosts must be added to `next.config.js`.

### Notifications, messages and customers

Notifications are not stored: `src/lib/admin/notifications-data.ts` reads them from pending work (unpaid and unpacked orders, new messages, payment issues, products sold out), so each one goes away when the work is done. Payment issues have no solved state and leave after 30 days. What was already seen is kept per browser in `localStorage`. `GET /api/admin/navigation-stats` feeds both the bell and the menu counters; call `refreshAdminActivity()` after resolving something without navigating.

- Message statuses and their dates change only through `getMessageStatusChange()` in `src/lib/messages.ts`. A message is marked as read from the browser, never while rendering, because links are prefetched.
- Customers are matched by email ignoring capitals (`createOrder`, `saveCustomer`, the inbox).
- What the buyer typed (name, email, phone, address) is saved in each order; `createOrder` links an existing customer record but never changes it, because nobody proves they own the email. Read it with `getOrderContact()` (`src/lib/checkout-contact.ts`), which falls back to the customer record in older orders. The address is required when a shipping method is chosen, except those whose name says "retiro".
- Emails go through Resend (`src/lib/email.ts`): password recovery and orders. The order texts and the rule for each status are in `src/lib/orders/order-emails.ts`; `queueOrderEmails()` sends them after the answer. Call it from every path that changes an order's status, once the transaction ended. The merchant can turn them off in the checkout options. Replies to messages open the merchant's own mail or WhatsApp. Build those links with `src/lib/contact-links.ts`, which completes Argentine phone numbers.
- Search text with `matchesText()` / `matchesDigits()` (`src/lib/db-search.ts`), and show dates with `formatDate()` / `formatDateTime()`: the server runs in UTC.

### Store look and motion

The store follows the merchant's original Tiendanube design; the reference is a local, git-ignored screenshot. `src/app/globals.css` has the base styles and `src/app/storefront.css`, loaded after it, that look plus the depth and motion: buttons drawn as physical keys (`--key-face`, `--key-edge`), titles on a thin line, almost square corners and slanted cuts. There is no animation library.

- Product grids are masonry: `ProductCard` with `masonry` measures itself and sets its row span. Columns must be `minmax(0, 1fr)` or a wide photo stretches them.
- The card button opens the quick shop when a variant has to be chosen first.
- Scroll effects are CSS only (`animation-timeline: view()`), inside `@supports` and `prefers-reduced-motion: no-preference`; without them everything is simply visible. They move `translate`, because hovering uses `transform`.
- `CartDrawer` leaves the page on `animationend`, so its closing animation must always exist, even with reduced motion (1 ms).

### Admin shell

The menu and the topbar search are both driven by `src/lib/admin/navigation.ts`: sections with their options, some of them order queues (`/admin/ventas?status=…`). The settings pages take their name and address from `configuracion/sections.ts`, and every one must be in the menu, because the settings area has no menu of its own. Its test fails if an entry points to a missing or `ComingSoon` page, so unfinished sections stay out of the menu. Use `formatPrice()` from `src/lib/utils/format.ts` for amounts instead of a local formatter. Customer-facing overlays go inside `StorefrontOnly` in the root layout.

## Environment variables

Start from `.env.example`. It does not list `RESEND_API_KEY` and `EMAIL_FROM` (without both, `/recuperar` tells the customer to write to the store), `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`, or the Vercel Blob credentials needed for uploads.

## Conventions

- `C4-TRACE:` comments explain the reason for a security or integrity decision. Keep them accurate when changing the code around them.
- `sdd/<feature>/` holds the proposal, spec, design and task documents for larger features.
