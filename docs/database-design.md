# Database design

MongoDB with Mongoose. Models and relations only. There is no real data in this repository.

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

  USER {
    string name
    string email
    string role "customer, admin, vendor"
    boolean isBlocked
    boolean isEmailVerified
    string refreshToken "SHA-256, select false"
    array addresses "embedded"
  }
  PRODUCT {
    string name
    string slug
    number price
    number discountPrice
    number stock
    string unit
    string sku
    boolean isActive
    object ratings "average, count"
    array images "url, public_id"
  }
  CATEGORY {
    string name
    string slug
    objectid parentCategory
    boolean isActive
  }
  CART {
    objectid user "unique"
    array items "product, quantity"
  }
  ORDER {
    array orderItems "name, price, image copied"
    object shippingAddress
    object paymentInfo "method, status, paidAt"
    number itemsPrice
    number couponDiscount
    number totalPrice
    string orderStatus
  }
  COUPON {
    string code "unique, uppercase"
    string discountType "percentage, fixed"
    number minOrderAmount
    number maxDiscount
    number usageLimit
    number usedCount
    date expiresAt
  }
  REVIEW {
    number rating "1 to 5"
    string comment
  }
```

## Models

| Model | Purpose | Notes |
|---|---|---|
| `User` | Account, role, block state, saved addresses | Password and refresh token are `select: false`. Password is hashed in a pre-save hook. Addresses are embedded because they are only read with the user. |
| `Product` | Catalog item | Slug is generated from the name. Both `slug` and `sku` are unique. Image `public_id` is kept so images can be deleted from Cloudinary. |
| `Category` | Category tree | Optional `parentCategory` gives one level of nesting or more. |
| `Cart` | One cart per user | `user` is unique and indexed. Items hold only product id and quantity, so prices are always read fresh. |
| `Order` | A placed order | Each line copies name, price and image, so old orders stay correct when a product changes. |
| `Coupon` | Discount rule | Percentage or fixed, optional cap, minimum order, expiry and usage limit. |
| `Review` | Product review | Unique index on `(product, user)`: one review per user per product. |

## Design choices

- **Snapshot, not reference, for order lines.** The order keeps the price paid and the product name at that time.
- **Prices are never read from the client.** The service loads the product and uses `discountPrice` when set.
- **Conditional stock update.** The filter `stock >= quantity` and the `$inc` happen in one database operation, so two buyers cannot take the last unit.
- **Refresh token stored as a hash.** The database never holds a usable token.
- **Embedded addresses, referenced orders.** Addresses are small and owned by the user. Orders are queried on their own, so they are separate.

## Known limits

- Coupon usage is checked and then counted in two steps, so two simultaneous orders could pass a usage limit by one. A conditional `$inc` with `usedCount < usageLimit` in the filter would close this.
- `Order.paymentInfo.method` is a free string in the schema. The service restricts it to `cod` and `sslcommerz`.
