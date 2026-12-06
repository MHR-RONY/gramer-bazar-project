# API overview

Method, route and purpose only. All routes are under `/api/v1`. No request or response bodies.

Access levels: **Public**, **Auth** (signed in, not blocked), **Admin**, **Admin or vendor**.
Every response uses one envelope: `{ success, message, data }`. Errors use `{ success: false, message, errors? }`.

## Auth (`/auth`, strict rate limit)

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/admin-exists` | Public | Whether the first admin has been created |
| POST | `/setup-admin` | Public, one time | Create the first admin. Refused once any admin exists |
| POST | `/register` | Public | Create a customer and send an email code |
| POST | `/verify-email/:userId` | Public | Confirm the code and sign in |
| POST | `/resend-otp/:userId` | Public | Send a new code |
| POST | `/login` | Public | Sign in. Access token in the body, refresh token in a cookie |
| POST | `/refresh` | Cookie | Rotate the refresh token and issue a new access token |
| POST | `/logout` | Auth | Clear the cookie and the stored token |
| POST | `/forgot-password` | Public, 3 per window | Email a reset link. Same answer whether or not the email exists |
| POST | `/reset-password/:token` | Public | Set a new password and end all sessions |
| GET | `/me` | Auth | Current user |
| PUT | `/update-profile` | Auth | Edit name and phone |

## Products (`/products`)

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/` | Public | List with search, filters and pagination |
| GET | `/:id` | Public | Product detail |
| POST | `/` | Admin or vendor | Create with up to 5 images |
| PUT | `/:id` | Admin or vendor | Edit, optionally replace images |
| DELETE | `/:id` | Admin | Delete |
| GET | `/:productId/reviews` | Public | Reviews of a product |
| POST | `/:productId/reviews` | Auth | Add a review (one per user) |
| DELETE | `/:productId/reviews/:reviewId` | Auth | Remove a review |

## Categories (`/categories`)

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/`, `/:id` | Public | List and detail |
| POST | `/` | Admin | Create |
| PUT, DELETE | `/:id` | Admin | Edit and delete |

## Cart (`/cart`, Auth)

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | The user's cart with current prices and stock |
| POST | `/` | Add an item, checked against stock |
| DELETE | `/` | Empty the cart |
| PUT | `/:itemId` | Change quantity, checked against stock |
| DELETE | `/:itemId` | Remove one item |

## Orders (`/orders`, Auth)

| Method | Route | Purpose |
|---|---|---|
| POST | `/` | Place an order from the cart or a list of items |
| GET | `/` | My orders, paginated |
| GET | `/:id` | One of my orders. Another user's order answers 404 |
| PUT | `/:id/cancel` | Cancel a pending order and restore stock |

## Coupons and addresses

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/coupons/validate` | Auth | Check a code against an amount and return the discount |
| GET, POST | `/addresses` | Auth | List and add saved addresses |
| PUT, DELETE | `/addresses/:addressId` | Auth | Edit and delete |
| PUT | `/addresses/:addressId/default` | Auth | Make one the default |

## Admin (`/admin`, role `admin` on the whole router)

| Method | Route | Purpose |
|---|---|---|
| GET | `/dashboard` | Counts, paid revenue, recent orders, top products, low stock |
| GET | `/orders` | All orders, filter by status or payment status |
| PUT | `/orders/:id/status` | Move an order through the allowed transitions |
| PUT | `/orders/:id/paid` | Mark an order paid and record the transaction ID |
| GET | `/users` | Search and list users |
| PUT | `/users/:id/block` | Block or unblock a user. Blocking ends their session |
| DELETE | `/users/:id` | Delete a user |
| GET, POST | `/coupons` | List and create coupons |
| DELETE | `/coupons/:id` | Delete a coupon |

## Other

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Liveness check |
