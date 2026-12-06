# Architecture

Gramer Bazar is a React single-page app (storefront and admin in one build) talking to an Express API on MongoDB. The API is strictly layered, and every request passes the same security pipeline before it reaches a controller.

## System overview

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

## Layers and what each may do

| Layer | Folder | Allowed | Not allowed |
|---|---|---|---|
| Routes | `routes/` | Pick middleware (auth, role, validation, upload), call a controller | Any logic |
| Controllers | `controllers/` | Call one service, set cookies, shape the JSON | Database calls |
| Services | `services/` | Business rules, Mongoose queries, throwing `ErrorResponse` | Reading `req` or `res` |
| Models | `models/` | Schemas, indexes, hooks (password hashing, slugs) | Business rules |
| Middleware | `middleware/` | Cross-cutting concerns | Feature logic |

Every controller is wrapped in `asyncHandler`, so there is no try/catch in controllers and every failure reaches one error handler.

## Request pipeline

```mermaid
flowchart TD
  A[Request] --> B[Helmet: security headers and CSP]
  B --> C[CORS: one explicit origin, credentials on]
  C --> D[JSON and cookie parsing, 1 MB limit]
  D --> E[sanitizeInput: drop keys starting with $ or containing a dot]
  E --> F[Rate limit: auth 10, general 100 per window]
  F --> G[Route guards: authenticate, requireRole]
  G --> H[validate: Zod schema for body, query or params]
  H --> I[Controller]
  I --> J[Service]
  J --> K[JSON envelope: success, message, data]
  G -. failure .-> X[errorHandler]
  H -. failure .-> X
  J -. failure .-> X
  X --> Y[Clean 4xx message, generic 500]
```

## Authentication

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as API
  participant D as MongoDB
  B->>A: POST /auth/login
  A->>D: find user, compare bcrypt hash, check not blocked
  A->>D: store SHA-256 of the new refresh token
  A-->>B: access token in the body, refresh token in an httpOnly cookie
  Note over B: access token lives in memory only
  B->>A: request with expired access token
  A-->>B: 401
  B->>A: POST /auth/refresh with the cookie, one shared in-flight call
  A->>D: token hash must equal the stored hash
  A->>D: store the hash of a new refresh token
  A-->>B: new access token and new cookie
  B->>A: retry the original request once
```

- **Access token:** 15 minutes by default, sent as a Bearer header, never written to `localStorage`.
- **Refresh token:** 7 days by default, httpOnly, `SameSite=strict`, `Secure` in production, scoped to `/api`. Only its SHA-256 is stored, so a database leak cannot be replayed.
- **Rotation:** each refresh issues a new refresh token. A token that does not match the stored hash is rejected with 401.
- **Blocking:** `authenticate` reads the user from the database on every request, so a blocked account stops working at once, and blocking also clears the stored refresh token.
- **Roles:** `customer`, `admin`, `vendor`. Registration always creates `customer`.
- **First admin:** a one-time endpoint creates the first admin and refuses once any admin exists. A count check after the insert undoes it if two requests raced.

## Order placement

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

Order status can only move forward: `pending` to `processing` or `cancelled`, `processing` to `shipped` or `cancelled`, `shipped` to `delivered`. Cancelling gives the stock back. Cash on delivery counts as paid when the order is delivered.

## Frontend structure

```mermaid
flowchart TD
  M[main.tsx] --> APP[App.tsx: providers and routes]
  APP --> UA[UserAuthContext]
  APP --> AA[AdminAuthContext]
  APP --> SF["Storefront pages (10)"]
  APP --> RA["RequireAdmin guard"] --> AD["Admin pages (6)"]
  SF --> API[lib/apiClient.ts]
  AD --> API
  UA --> API
  AA --> API
```

`apiClient.ts` is the only place that calls `fetch`. It adds the Bearer header, handles the refresh-and-retry, and turns error responses into a typed `ApiError`.

## Known limits

- Online payment (SSLCommerz) is not integrated. Only cash on delivery is complete.
- The stock reservation is not wrapped in a database transaction. It rolls back by hand.
- There are no automated tests for the backend.
