<div align="center">

<img src="assets/banner.svg" alt="Gramer Bazar banner" width="100%">

<p><code>An online store for traditional village food: a React storefront and admin panel on a layered TypeScript Express API with atomic stock, coupons and refresh-token auth</code></p>

<p>
<a href="https://gramer-bazar.vercel.app/"><img src="https://img.shields.io/badge/LIVE%20DEMO-gramer--bazar.vercel.app-fbbf24?style=for-the-badge&labelColor=0B0E1A" alt="Live demo"></a>
<img src="https://img.shields.io/badge/SOURCE-Private%20(samples%20only)-8B7CF6?style=for-the-badge&logo=github&logoColor=C084FC&labelColor=0B0E1A" alt="Source: private, samples only">
<img src="https://img.shields.io/badge/TYPE-Client%20project-6366F1?style=for-the-badge&labelColor=0B0E1A" alt="Client project">
</p>

<p>
<img src="https://img.shields.io/badge/React%2018-0B0E1A?style=flat-square&logo=react&logoColor=8B7CF6" alt="React 18">
<img src="https://img.shields.io/badge/TypeScript-0B0E1A?style=flat-square&logo=typescript&logoColor=8B7CF6" alt="TypeScript">
<img src="https://img.shields.io/badge/Vite-0B0E1A?style=flat-square&logo=vite&logoColor=8B7CF6" alt="Vite">
<img src="https://img.shields.io/badge/Tailwind%20CSS-0B0E1A?style=flat-square&logo=tailwindcss&logoColor=8B7CF6" alt="Tailwind CSS">
<img src="https://img.shields.io/badge/Node.js-0B0E1A?style=flat-square&logo=nodedotjs&logoColor=8B7CF6" alt="Node.js">
<img src="https://img.shields.io/badge/Express-0B0E1A?style=flat-square&logo=express&logoColor=8B7CF6" alt="Express">
<img src="https://img.shields.io/badge/MongoDB-0B0E1A?style=flat-square&logo=mongodb&logoColor=8B7CF6" alt="MongoDB">
<img src="https://img.shields.io/badge/Zod-0B0E1A?style=flat-square&logo=zod&logoColor=8B7CF6" alt="Zod">
<img src="https://img.shields.io/badge/Cloudinary-0B0E1A?style=flat-square&logo=cloudinary&logoColor=8B7CF6" alt="Cloudinary">
</p>

<p>
<a href="#-showcase-notice">Notice</a> · <a href="#-overview">Overview</a> · <a href="#-preview">Preview</a> · <a href="#-highlights">Highlights</a> · <a href="#-architecture">Architecture</a> · <a href="#-backend-structure">Backend tree</a> · <a href="#-security-design">Security</a> · <a href="#-engineering-notes">Engineering</a> · <a href="#-code-samples">Code samples</a> · <a href="#-tech-stack">Tech Stack</a> · <a href="#-whats-in-the-private-repository">Private repo</a> · <a href="#-author">Author</a>
</p>

</div>

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Showcase notice

> **This is a showcase repository.** It contains selected, simplified code samples only. The full source code is private. Please contact me before any use or collaboration: [mhrrony.com](https://mhrrony.com)

Gramer Bazar was built for a client, and I own the code and the right to show it. The live store is at **[gramer-bazar.vercel.app](https://gramer-bazar.vercel.app/)**. Nothing in this repository runs on its own. See [What's in the private repository](#-whats-in-the-private-repository).

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Overview

Gramer Bazar sells traditional village food (দেশি-খাঁটি খাবার) online. Customers browse by category, search, add to a cart, apply a coupon and check out. The shop owner runs orders, customers, payments and coupons from an admin panel.

I built both sides myself. The frontend is a React and TypeScript single-page app, with the storefront and the admin panel in one build. The backend is an Express API in TypeScript on MongoDB. The backend is the part I want you to look at, because it is where the hard rules live:

- **The server owns the money.** Prices, coupon discounts and totals are recomputed from the database on every order. Anything the browser sends about price is ignored.
- **Stock cannot be oversold.** Stock is reserved with one conditional database update per item, and handed back if anything later fails.
- **Sessions are built to limit damage.** A short-lived access token lives in memory only, and a rotating refresh token lives in an httpOnly cookie, stored as a hash.

> **Honest scope.** Cash on delivery is the only complete payment method. SSLCommerz is accepted as a method name but is not integrated, so those orders stay unpaid. The backend has no automated tests yet. The [Engineering notes](#-engineering-notes) list this and the other gaps in full.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Preview

<table width="100%">
<tr>
<td width="50%" valign="top">

**Storefront home**<br/>
<img src="docs/images/home-page.png" alt="Gramer Bazar storefront home page" width="100%">

</td>
<td width="50%" valign="top">

**Product details**<br/>
<img src="docs/images/product-details.png" alt="Product details page with price, stock and reviews" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Checkout**<br/>
<img src="docs/images/checkout.png" alt="Checkout with address, coupon and order summary" width="100%">

</td>
<td width="50%" valign="top">

**Admin panel**<br/>
<img src="docs/images/admin-panel.png" alt="Admin dashboard with orders, revenue and low stock" width="100%">

</td>
</tr>
</table>

Open the [live demo](https://gramer-bazar.vercel.app/) to browse the store.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Highlights

<table width="100%">
<tr>
<td width="33%" valign="top">

**Atomic stock**<br/>
One conditional update per item (`stock >= qty`, then `$inc`). A failure rolls back the items already taken.

</td>
<td width="33%" valign="top">

**Server-side pricing**<br/>
The order service loads each product and uses its price. Coupon discount and total are recomputed on the server.

</td>
<td width="33%" valign="top">

**Coupon engine**<br/>
Percentage or fixed, optional cap, minimum order, expiry and usage limit, with a discount that never exceeds the order.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Rotating refresh tokens**<br/>
15 minute access token in memory, 7 day refresh token in an httpOnly cookie, stored only as a SHA-256 hash.

</td>
<td width="33%" valign="top">

**Silent re-login**<br/>
The client refreshes once on a 401, with one shared request for many parallel calls, then retries.

</td>
<td width="33%" valign="top">

**Admin dashboard**<br/>
Counts, paid revenue, recent orders, best sellers and a low-stock list from MongoDB aggregations.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Safe uploads**<br/>
Images are checked by their first bytes (JPEG, PNG, WebP), 5 MB and 5 files at most, before Cloudinary.

</td>
<td width="33%" valign="top">

**Order status machine**<br/>
Only allowed moves are accepted. Cancelling gives stock back. Cash on delivery counts as paid on delivery.

</td>
<td width="33%" valign="top">

**Email OTP and reset**<br/>
Verification code at sign-up, and a password reset that answers the same whether or not the email exists.

</td>
</tr>
</table>

Beyond that: product search and pagination, categories with parents, one review per user per product, saved addresses, a server-synced cart that checks stock, and user blocking that applies on the next request.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Architecture

Every request passes the same security pipeline, then the layers below. Routes only choose guards. Controllers only shape the answer. Services hold all rules and all database calls.

```mermaid
flowchart LR
  subgraph Browser
    SPA["React 18 SPA<br/>storefront + admin<br/>access token in memory"]
  end
  subgraph API["Express API, /api/v1"]
    SEC["Security pipeline<br/>Helmet CSP, CORS, sanitizer, rate limits"]
    RT["Routes<br/>guards and validation only"]
    CT["Controllers<br/>shape the response"]
    SV["Services<br/>business rules and Mongoose"]
  end
  DB[("MongoDB<br/>7 models")]
  CL["Cloudinary<br/>product images"]
  BR["Brevo<br/>OTP and order emails"]

  SPA -- "Bearer token + httpOnly refresh cookie" --> SEC --> RT --> CT --> SV --> DB
  SV --> CL
  SV --> BR
```

### Order placement

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant S as orderService
  participant P as Products
  participant O as Orders
  C->>S: items or cart, address, payment method, coupon code
  S->>P: load each product, price comes from the database
  S->>S: recompute subtotal, coupon discount and total
  loop each item
    S->>P: update where stock is enough, decrement
  end
  alt any item fails
    S->>P: give back what was already taken
    S-->>C: 400 insufficient stock
  else all reserved
    S->>O: create order as pending
    Note over S,O: if create fails, stock is restored
    S->>S: count the coupon use, clear the cart
    S-->>C: order, confirmation email sent best effort
  end
```

### Data model

```mermaid
erDiagram
  USER ||--o| CART : has
  USER ||--o{ ORDER : places
  USER ||--o{ REVIEW : writes
  PRODUCT ||--o{ REVIEW : receives
  CATEGORY ||--o{ PRODUCT : groups
  CATEGORY ||--o{ CATEGORY : parent_of
  ORDER }o--o{ PRODUCT : snapshots
  ORDER }o--o| COUPON : applies_by_code
  CART }o--o{ PRODUCT : holds
```

More: [`docs/architecture.md`](docs/architecture.md) (pipeline, auth flow, layers) · [`docs/database-design.md`](docs/database-design.md) (fields and design choices) · [`docs/api-overview.md`](docs/api-overview.md) (every route)

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Backend structure

This is the real layout of the private backend (62 TypeScript files). Files marked **sample** are published in [`code-samples/`](code-samples/). The rest are private.

```text
backend/
├── package.json
├── tsconfig.json
└── src/
    ├── server.ts                 # sample: app bootstrap, Helmet, CORS, rate limits, error handler
    ├── config/
    │   ├── index.ts              # reads and checks environment variables in one place
    │   ├── database.ts           # MongoDB connection
    │   ├── cloudinary.ts         # image storage setup
    │   └── brevo.ts              # email provider setup
    ├── routes/                   # 10 files. Guards, validation, upload. No logic.
    │   ├── index.ts              # sample: versioned router, reviews nested under products
    │   ├── adminRoutes.ts        # sample: one admin guard for the whole router
    │   ├── authRoutes.ts · productRoutes.ts · categoryRoutes.ts · cartRoutes.ts
    │   └── orderRoutes.ts · reviewRoutes.ts · couponRoutes.ts · addressRoutes.ts
    ├── controllers/              # 9 files. Call a service, shape the JSON, wrapped in asyncHandler.
    │   └── auth · product · category · cart · order · review · coupon · address · admin
    ├── services/                 # 11 files. All business rules and all Mongoose calls.
    │   ├── orderService.ts       # sample: pricing, atomic stock, status machine
    │   ├── authService.ts        # sample: tokens, rotation, OTP, first admin
    │   ├── couponService.ts      # sample: discount rules
    │   ├── adminService.ts       # sample: dashboard aggregation, user management
    │   └── product · category · cart · review · address · cloudinary · email
    ├── middleware/               # 7 files
    │   ├── auth.ts               # sample: authenticate and requireRole
    │   ├── upload.ts             # sample: magic-byte image validation
    │   ├── sanitize.ts           # sample: NoSQL operator stripping
    │   ├── validate.ts           # sample: Zod validation for body, query, params
    │   ├── errorHandler.ts       # sample: one place that formats errors
    │   ├── rateLimiter.ts        # sample: general, auth and reset limits
    │   └── asyncHandler.ts
    ├── models/                   # 7 Mongoose models
    │   ├── Order.ts              # sample: order lines copy name and price
    │   └── User · Product · Category · Cart · Coupon · Review
    ├── validators/               # 8 Zod schemas, one file per resource
    ├── utils/
    │   ├── cookies.ts            # sample: refresh cookie options
    │   └── jwt · tokenGenerator · validators
    └── types/                    # typings for the email SDK
```

### How a request moves through these folders

`POST /api/v1/orders`

| Step | File | What happens |
|---|---|---|
| 1 | `server.ts` | Helmet, CORS, JSON parsing, sanitizer, rate limit |
| 2 | `routes/orderRoutes.ts` | `authenticate`, then `validate(placeOrderSchema)` |
| 3 | `validators/orderValidators.ts` | Zod checks the body shape |
| 4 | `controllers/orderController.ts` | Calls `placeOrder` and returns 201 |
| 5 | `services/orderService.ts` | Prices from the database, coupon, stock, order, email |
| 6 | `models/Order.ts` | Schema and defaults |
| 7 | `middleware/errorHandler.ts` | Any thrown `ErrorResponse` becomes a clean JSON error |

### Frontend structure

```text
src/
├── main.tsx · App.tsx            # providers and routes
├── lib/
│   └── apiClient.ts              # sample: the only place that calls fetch
├── contexts/
│   ├── AdminAuthContext.tsx      # sample: admin session
│   └── UserAuthContext.tsx
├── pages/
│   ├── storefront/               # 10 pages: Index, AllProducts, CategoryListing, ProductPreview,
│   │                             #   Checkout, SearchResults, Profile, OfferZone, BestSeller, Category
│   └── admin/                    # 6 pages: Dashboard, Orders, Customers, Payments, Settings, Login
├── components/
│   ├── storefront/               # header, footer, hero, product cards, cart, auth modal
│   ├── admin/                    # shell, route guard, products, orders, coupons, customers
│   ├── checkout/
│   └── ui/                       # shadcn/ui primitives
├── data/                         # API wrappers per area (admin and storefront)
└── hooks/ · test/
```

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Security design

| Concern | What the code does |
|---|---|
| Passwords | bcrypt with a configurable cost (default 12). Hidden from queries by `select: false` |
| Access token | 15 minutes, Bearer header, kept in memory in the browser |
| Refresh token | 7 days, httpOnly, `SameSite=strict`, `Secure` in production, only a SHA-256 stored |
| Reuse | A token that does not match the stored hash is rejected with 401 |
| Blocked users | The user is re-read on every request, so a block applies at once and the refresh token is cleared |
| Roles | `customer`, `admin`, `vendor`. Registration always creates `customer`. Role guard on routes |
| First admin | One-time endpoint, refused once an admin exists, with a post-insert race check |
| Injection | Zod validates every body. `$` and dotted keys are stripped from body, query and params |
| Headers and CORS | Helmet with a strict CSP. CORS accepts one origin, and a wildcard stops the server in production |
| Rate limits | General, stricter on auth, strictest on password reset |
| Uploads | Memory storage, magic-byte check, 5 MB and 5 files, then Cloudinary. The file extension is never trusted |
| Errors | Mongoose errors become 4xx messages. Server errors are logged and the client sees a generic 500 |
| Object access | Another user's order answers 404, so ids cannot be probed |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Engineering notes

### Challenges and how I solved them

| Challenge | What I did |
|---|---|
| **Two customers buying the last unit** | Stock is taken with `findOneAndUpdate` where `stock >= quantity`, so the check and the decrement are one operation. |
| **A later item fails after earlier stock was taken** | The service remembers each item it decremented and gives it back before throwing. It does the same if creating the order fails. |
| **Never trust a price from the browser** | The service loads every product and builds the lines from database prices. The coupon discount is recomputed, and the client value is ignored. |
| **Old orders must not change when a product does** | Each order line copies the name, price and image at purchase time. |
| **A stolen access token must not live long** | It lasts 15 minutes and lives in memory, so there is nothing for an XSS script to read from storage. |
| **Many requests fail at once when the token expires** | The client shares one in-flight refresh call among all of them, then retries each request once. |
| **Revealing which emails have accounts** | Password reset answers the same either way. Login answers "Invalid credentials" for both a bad email and a bad password. |
| **Fake image files** | Uploads are rejected unless the first bytes match JPEG, PNG or WebP. |
| **Two people running the first-admin setup at once** | After the insert, the service counts admins. If there is more than one, it deletes its own insert and refuses. |

### What I would change today

I list these on purpose. They are real limits of the version that is live.

- **Online payment.** SSLCommerz is not integrated. The order accepts the method name and stays unpaid. Admin "mark paid" is manual. The next step is session creation, a redirect and a signed callback that checks the amount.
- **Tests.** The frontend has one placeholder test and the backend has none. I would start with order placement (stock rollback, coupon edge cases), refresh-token rotation and the status machine.
- **Coupon limits.** The usage limit is checked, then the counter is incremented, in two steps. Two simultaneous orders could pass a limit by one. A conditional `$inc` would close it.
- **Shipping and tax.** The order service takes these two amounts from the request body. A server-side rule by area and weight is the correct fix.
- **Transactions.** Stock rollback is done by hand. On a replica set I would use one transaction.
- **OTP.** The four digit email code uses `Math.random`. I would use `crypto.randomInt` and six digits.
- **Admin dashboard.** The 7 day chart uses a fallback array, and customer order totals are placeholders. Both need aggregation endpoints.
- **Bundle size.** The frontend ships as one large chunk. I would split it by route.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Code samples

Fifteen backend files and two frontend files, published in the same folders they live in. They are copied from the production source with only a header comment added, so you can read the real code. They do not run on their own, because the models, config and services around them are private.

### Backend

| File | What it shows |
|---|---|
| [`services/orderService.ts`](code-samples/backend/services/orderService.ts) | Order placement: server-side pricing, atomic stock with rollback, coupon, status machine |
| [`services/authService.ts`](code-samples/backend/services/authService.ts) | Token issue and rotation, hashed refresh token, OTP, safe reset, first-admin bootstrap |
| [`services/couponService.ts`](code-samples/backend/services/couponService.ts) | Coupon rules as a small, readable calculation |
| [`services/adminService.ts`](code-samples/backend/services/adminService.ts) | Dashboard aggregations and guarded user management |
| [`middleware/auth.ts`](code-samples/backend/middleware/auth.ts) | `authenticate` and `requireRole` |
| [`middleware/upload.ts`](code-samples/backend/middleware/upload.ts) | Magic-byte image validation |
| [`middleware/sanitize.ts`](code-samples/backend/middleware/sanitize.ts) | NoSQL operator stripping |
| [`middleware/validate.ts`](code-samples/backend/middleware/validate.ts) | One Zod middleware for body, query and params |
| [`middleware/errorHandler.ts`](code-samples/backend/middleware/errorHandler.ts) | One error format, no leaked internals |
| [`middleware/rateLimiter.ts`](code-samples/backend/middleware/rateLimiter.ts) | Three rate limits from configuration |
| [`models/Order.ts`](code-samples/backend/models/Order.ts) | Order schema with price snapshots |
| [`routes/adminRoutes.ts`](code-samples/backend/routes/adminRoutes.ts) | Routes with guards only, no logic |
| [`routes/index.ts`](code-samples/backend/routes/index.ts) | Versioned router with nested reviews |
| [`utils/cookies.ts`](code-samples/backend/utils/cookies.ts) | Refresh cookie options |
| [`server.ts`](code-samples/backend/server.ts) | App bootstrap and the security pipeline |

### Frontend

| File | What it shows |
|---|---|
| [`apiClient.ts`](code-samples/frontend/apiClient.ts) | In-memory token, shared refresh on 401, retry, typed errors |
| [`AdminAuthContext.tsx`](code-samples/frontend/AdminAuthContext.tsx) | Admin-only session restored from the refresh cookie |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Tech Stack

| Layer | Technologies | Purpose |
|---|---|---|
| Frontend | React 18, TypeScript, Vite 5, React Router 6 | Single-page app |
| UI | Tailwind CSS 3, shadcn/ui (Radix), Recharts | Components and admin charts |
| Data and forms | TanStack Query, React Hook Form, Zod | Server state, forms, validation |
| Backend | Node.js, Express 4, TypeScript (ESM) | REST API in layers |
| Database | MongoDB with Mongoose 8 | Users, products, orders, coupons |
| Validation | Zod 4 | Request validation on every route |
| Auth | jsonwebtoken, bcryptjs, httpOnly cookies | Access and refresh tokens |
| Security | Helmet, express-rate-limit, CORS, a custom sanitizer | Headers, limits, injection guard |
| Media | Cloudinary, Multer | Product images |
| Email | Brevo | Verification codes, reset links, order confirmation |
| Tooling | tsx, ESLint, Vitest | Dev server, lint, tests |

<img src="assets/divider.svg" width="100%" alt="">

## ◈ My role

I designed and built the whole product: the React storefront and admin panel, the Express API, the data model, the authentication and the order and coupon rules. I also set up the deployment for the client.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ What's in the private repository

This repository is a guided excerpt. These parts exist in the full project and are **not published here**:

| Area | Private |
|---|---|
| Backend | 9 controllers, 6 more models, 8 validators, 7 more services, the remaining routes and utilities, configuration |
| Frontend | All pages and components, shadcn/ui setup, the storefront and admin data layer |
| Configuration | Environment files, deployment settings, the Vite proxy |
| Content | Product data, images, customer and order records |
| Docs | Internal handoff notes and the full API reference |

[`.env.example`](.env.example) lists the names of the variables the backend reads, with placeholder values only.

<img src="assets/divider.svg" width="100%" alt="">

## ◈ Author

**Mhr Rony**: Full-stack developer (MERN and TypeScript) from Bangladesh. Founder of DevStation IT.

<p>
  <a href="https://mhrrony.com"><img src="https://img.shields.io/badge/Portfolio-mhrrony.com-0B0E1A?style=flat-square&logo=googlechrome&logoColor=9B8CFA" alt="Portfolio"></a>
  <a href="https://github.com/MHR-RONY"><img src="https://img.shields.io/badge/GitHub-MHR--RONY-0B0E1A?style=flat-square&logo=github&logoColor=EEF0FA" alt="GitHub"></a>
  <a href="https://devstationit.com"><img src="https://img.shields.io/badge/DevStation%20IT-devstationit.com-0B0E1A?style=flat-square&logo=googlechrome&logoColor=8B7CF6" alt="DevStation IT"></a>
</p>

<sub>All rights reserved. See [LICENSE](LICENSE). Please contact me before any use or collaboration.</sub>
