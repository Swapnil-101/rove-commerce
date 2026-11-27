# API usage

Base path `/api`. All business endpoints require an active authenticated session. Use Swagger at `/api/docs` for request schemas and interactive calls; `/api/openapi.json` is machine-readable.

## Conventions

- Cookie clients send `Origin: <WEB_ORIGIN>` for mutations. Access and refresh cookies are HttpOnly; do not put them in localStorage.
- JSON request bodies use `Content-Type: application/json`; attachments use multipart with field `file`.
- Lists accept `page` (1-based), `limit` (1–100), `q` and relevant `status` filters. Returns `{items,total,page,limit,pages}`. Global search returns bounded `{products,orders,customers}` arrays.
- Money is integer USD cents; dates are ISO 8601 timestamps. The UI displays local dates and currency labels.
- Error payloads have `statusCode`, `message` (string or validation messages) and `requestId`. Validation: 400; unauthenticated/revoked session: 401; forbidden role/origin: 403; missing record: 404; business/uniqueness/concurrency conflict: 409; throttling: 429. Some middleware errors return a minimal message.

## Endpoints

| Method/path                          | Purpose                                            | Write role                 |
| ------------------------------------ | -------------------------------------------------- | -------------------------- |
| POST `/auth/login`                   | Validate credentials, set access/refresh cookies   | Public                     |
| POST `/auth/refresh`                 | Rotate refresh credential; replay revokes session  | Refresh cookie             |
| GET `/auth/me`                       | Current public user fields                         | Any signed-in role         |
| POST `/auth/logout`                  | Revoke current session and clear cookies           | Own account                |
| GET/DELETE `/auth/sessions[/id]`     | List/revoke own devices                            | Own account                |
| GET/POST `/products`                 | Paginated catalog / create with variants and media | Admin, Operations          |
| GET/PATCH `/products/:id`            | Product details / metadata/status update           | Admin, Operations          |
| GET `/products/categories`           | Category options                                   | Read                       |
| PATCH `/products/variants/:id/price` | Set base price                                     | Admin, Operations          |
| POST `/products/:id/media`           | Add HTTPS image metadata                           | Admin, Operations          |
| GET/POST `/inventory`                | Balances / opening stock                           | Admin, Operations          |
| GET `/inventory/warehouses`          | Warehouse options                                  | Read                       |
| GET `/inventory/:id/movements`       | Paginated stock movements                          | Read                       |
| POST `/inventory/:id/adjust`         | Signed stock change with a reason                  | Admin, Operations          |
| POST `/inventory/transfer`           | Atomic warehouse transfer                          | Admin, Operations          |
| GET/POST `/orders`                   | Order list / idempotent order and reservation      | Admin, Operations          |
| GET `/orders/:id`                    | Items, reservations and full history               | Read                       |
| PATCH `/orders/:id/status`           | Guarded, versioned transition                      | Admin, Operations          |
| GET `/marketplaces`                  | Channel health and counts                          | Read                       |
| POST `/marketplaces/:id/sync`        | Queue ALL, CATALOG or ORDERS sync                  | Admin, Operations          |
| PATCH `/marketplaces/:id/connection` | Set mock connection and connector grants           | Admin                      |
| GET `/marketplaces/:id/listings`     | Listing overrides and sync state                   | Read                       |
| PATCH `/marketplaces/listings/:id`   | Set/clear price and inventory caps                 | Admin, Operations          |
| GET `/marketplaces/:id/mock-orders`  | Source purchases and linked platform orders        | Read                       |
| POST `/marketplaces/:id/mock-orders` | Simulate a purchase against published availability | Admin, Operations          |
| GET `/marketplaces/:id/sync-runs`    | Paginated sync receipts and errors                 | Read                       |
| GET/POST `/customers`                | Customer search / create                           | Admin, Operations, Support |
| GET/POST `/support`                  | Ticket list / create with SLA                      | Admin, Operations, Support |
| GET/PATCH `/support/:id`             | Ticket detail / status update                      | Admin, Operations, Support |
| POST `/support/:id/attachments`      | Upload PNG/JPEG/PDF up to 5 MB                     | Admin, Operations, Support |
| GET `/support/attachments/:id`       | Authenticated attachment download                  | Read                       |
| GET `/dashboard?days=7,30,90`        | KPIs, trend and channel aggregates                 | Read                       |
| GET `/notifications`                 | Own notifications and unread count                 | Own account                |
| PATCH `/notifications/:id/read`      | Mark own notification read                         | Own account                |
| GET `/activity`                      | Business audit timeline                            | Read                       |
| GET `/search?q=...`                  | Search products, orders, customers                 | Read                       |
| GET `/events`                        | Authenticated SSE invalidation stream              | Read                       |
| GET `/health`                        | PostgreSQL and Redis health                        | Public                     |

GET operations marked Read accept all four roles. List filters are module-specific: inventory accepts `status=LOW`, orders accept workflow status and `marketplace=AMAZON` etc., tickets accept OPEN/IN_PROGRESS/RESOLVED.

## Create an order

```http
POST /api/orders
Content-Type: application/json
Origin: http://127.0.0.1:3000
Idempotency-Key: a-unique-client-request-uuid
```

```json
{
  "customerId": "customer-uuid",
  "marketplaceId": "marketplace-uuid",
  "items": [{ "stockId": "warehouse-stock-uuid", "quantity": 2 }]
}
```

The server selects the variant and price from stock/listing records. Never accept a client-provided total. Reuse an idempotency key only for exactly the same intended request. A conflicting payload returns 409. Successful creation returns the order with `status=PENDING`, `version=0` and a server-generated order number.

## Transition an order

```json
{ "status": "CONFIRMED", "version": 0, "note": "Ready for fulfillment" }
```

PATCH `/orders/:id/status`. The current version must match. Re-fetch after a 409; never silently overwrite another operator's change.

## Stock changes

POST `/inventory/:id/adjust`: `{"quantity":-2,"reason":"Damaged units removed"}`. POST `/inventory/transfer`: `{"fromStockId":"uuid","toWarehouseId":"uuid","quantity":2,"reason":"Rebalance locations"}`. Both enforce available inventory in PostgreSQL and append movement/audit records.

## Listing overrides

PATCH `/marketplaces/listings/:id`: `{"priceOverrideCents":12999,"inventoryOverride":25}`. Use JSON `null` to remove an override. Inventory caps can only reduce advertised availability. Run a sync to publish the updated listing through the mock adapter.

## Connected mock stores

POST `/marketplaces/:id/sync` accepts `{"scope":"ALL"}` (default), `CATALOG` or `ORDERS`, returning a queued run. Poll `/marketplaces/:id/sync-runs` for completion, counts and errors. ALL imports purchases before publishing availability. Imported purchases use the ordinary order reservation engine with an external-order-derived idempotency key.

PATCH `/marketplaces/:id/connection` accepts `{"connectionStatus":"CONNECTED","permissions":["CATALOG_READ","CATALOG_WRITE","PRICING_READ","PRICING_WRITE","INVENTORY_READ","INVENTORY_WRITE","ORDERS_READ","ORDERS_WRITE","CUSTOMERS_READ","WEBHOOKS_MANAGE"]}`. Only Admin can change these settings. Every store starts with all ten grants. Connector scopes are checked in addition to platform RBAC: missing grants return 403, disconnected stores and configuration changes during queued/running syncs return 409.

POST `/marketplaces/:id/mock-orders` requires no body and generates a fictional single-item purchase using a published, available listing. It does not create a platform order until an order sync imports it. See [mock marketplace behavior](mock-marketplaces.md) for current-price semantics and recovery details.
