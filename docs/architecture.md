# Architecture and engineering decisions

## High-level design

```mermaid
flowchart LR
  Browser[Browser]
  Web[Next.js App Router]
  API[NestJS API]
  Auth[JWT + database sessions + RBAC]
  Modules[Products / Orders / Inventory / Support]
  PG[(PostgreSQL + Prisma)]
  Redis[(Redis cache + rate limits + PubSub)]
  Worker[Durable job worker]
  Adapters[Mock marketplace adapters]
  Files[Private attachment storage]
  Browser -->|HTTPS, HttpOnly cookies| Web
  Web -->|Same-origin /api proxy| API
  API --> Auth
  API --> Modules
  Modules -->|Transactions| PG
  API --> Redis
  API -->|Authorized uploads/downloads| Files
  PG -->|Leased jobs, SKIP LOCKED| Worker
  Worker --> Adapters
  Worker --> Redis
  Redis -->|Events| API
  API -->|Server-sent events| Browser
```

One merchant, multiple marketplaces, three warehouses. A modular monolith keeps inventory reservations and order creation in the same database transaction. A queue and adapter boundary give independent scaling paths without introducing distributed transactions before they are needed.

## Data model

```mermaid
erDiagram
  User ||--o{ Session : owns
  Session ||--o{ RefreshToken : rotates
  User ||--o{ Notification : receives
  Category ||--o{ Product : groups
  Product ||--|{ Variant : defines
  Product ||--o{ Media : describes
  Variant ||--o{ Listing : publishes
  Marketplace ||--o{ Listing : contains
  Marketplace ||--o{ MarketplaceSyncRun : records
  Marketplace ||--o{ MockMarketplaceOrder : receives
  Order ||--o| MockMarketplaceOrder : imports
  Variant ||--o{ Stock : holds
  Warehouse ||--o{ Stock : stores
  Stock ||--o{ InventoryMovement : records
  Customer ||--o{ Order : places
  Marketplace ||--o{ Order : originates
  Order ||--|{ OrderItem : snapshots
  Variant ||--o{ OrderItem : references
  Order ||--o{ OrderHistory : tracks
  Order ||--o{ Reservation : reserves
  Stock ||--o{ Reservation : allocates
  Customer ||--o{ Ticket : opens
  Ticket ||--o{ Attachment : includes
  Activity {
    uuid id PK
    uuid actorId
    string entityType
    string entityId
    json metadata
  }
  Job {
    uuid id PK
    string type
    json payload
    string status
    int attempts
    datetime lockedAt
    datetime availableAt
  }
  Stock {
    uuid id PK
    uuid warehouseId FK
    uuid variantId FK
    int onHand
    int reserved
    int lowStockThreshold
  }
  Order {
    uuid id PK
    string number UK
    string idempotencyKey UK
    string requestHash
    int totalCents
    int version
  }
```

The complete schema and reproducible initial migration live in `prisma/`. UUID identifiers, foreign keys, unique SKU and marketplace/variant keys, status/date indexes and database check constraints protect integrity independently of the API.

## Inventory and order correctness

- Available units = on hand minus reserved. Cached values never authorize sales.
- Order creation is one serializable transaction: price snapshot, order items, conditional stock increments, reservations, status history, audit record and outbox job.
- Conditional SQL updates require enough available units. Sorted stock IDs reduce deadlocks; serialization conflicts retry at most three times.
- Invalid items roll back the whole order. Duplicate lines for a variant are rejected so fulfillment remains unambiguous.
- An idempotency key and request hash prevent accidental duplicate order submission.
- Allowed transitions: pending → confirmed → packed → shipped → delivered. Cancellation is allowed before shipping. Terminal states cannot reopen.
- The version field rejects stale status changes. Shipping consumes on-hand and reserved stock; cancellation releases reservations.
- Pending reservations expire after 30 minutes and are cancelled by a worker. Confirmed reservations stay active until shipment or cancellation; they are not automatically sold to someone else.
- Transfers debit and credit the same variant atomically, with paired movement records and one reference. Reserved units cannot be transferred or removed.
- Monetary values are integer USD cents. Checkout/payment settlement, tax and FX are outside the assignment.

## Authentication and security

- Passwords use bcrypt with cost 12. Login errors do not disclose whether an account exists.
- Access JWTs last 15 minutes; sessions last seven days. Each API request checks the active session and current database role, making revocation immediate.
- Refresh credentials are 48-byte random values; only SHA-256 digests are stored. Rotation atomically consumes the old token. Replaying it revokes its session.
- Browser credentials stay in HttpOnly, SameSite=Lax cookies; production cookies are Secure. The frontend coordinates refreshes across tabs with Web Locks where supported.
- Cookie mutations enforce an allowed Origin; cross-site fetches are refused. JSON-only mutations prevent simple form login CSRF. No user-selected organization headers affect authorization.
- Roles are server-side decorators, with corresponding hidden UI controls. This is a single-merchant system: authenticated roles can read business data; writes follow the permissions table in the README.
- Redis is required at normal startup. If it later fails, login limiting fails closed while general API limiting fails open for existing sessions; stock correctness remains in PostgreSQL.
- Helmet, Redis-backed login/API limits, bounded DTOs, pagination caps, request IDs and structured logs. SQL search parameters are bound, never interpolated into SQL strings.
- Attachments are limited to one 5 MB PNG/JPEG/PDF, verified by content signature, assigned random storage keys, and downloaded through an authenticated endpoint with nosniff and attachment disposition.
- Never log passwords, cookies, JWTs, request bodies or environment values.

## Background work and real-time delivery

`Job` doubles as a transactional outbox and durable work queue. Workers atomically claim with `FOR UPDATE SKIP LOCKED`, use finite leases, recover abandoned jobs, retry with exponential backoff and mark exhausted jobs failed. Marketplace listing upserts are idempotent. Catalog sync processes bounded batches of 100 variants; order imports read batches of 50 source purchases. Mock connectors generate deterministic external listing IDs and never contact real marketplaces.

Each mock store persists its account identity, connection state and ten connector grants. Listing snapshots retain published price and availability separately from configured overrides. A scoped sync first imports purchases through the existing transactional order engine, then publishes inventory reflecting new reservations. External-order-derived idempotency keys and unique source-to-platform links recover safely after a worker crash. Individual failed purchases produce a PARTIAL receipt and can be retried. Connection settings and listing overrides are locked while a sync is queued/running. Connector grants are enforced independently of application RBAC. See [mock integration details](mock-marketplaces.md).

Workers publish invalidations through Redis PubSub. Authenticated SSE connections refetch the relevant queries. A 20-second heartbeat rechecks sessions and provides a polling fallback. The PostgreSQL records remain the source of truth if a transient event is missed.

Worker execution is at least once. Duplicate generic invalidations are harmless. Low-stock notifications have a one-hour deduplication check, which is best effort under multiple workers. A production rollout should add a unique notification delivery key and job lease heartbeats before running long external syncs.

## Performance decisions

- Server rendering for initial dashboard data; interactive sections use TanStack Query.
- Charts are lazy-loaded; App Router splits route bundles.
- Bounded list queries and separate counts; details load only on demand.
- Dashboard totals use SQL aggregates and a 15-second Redis cache, explicitly invalidated after mutations.
- PostgreSQL trigram GIN indexes support contains search across names, SKUs, emails and order numbers; relational indexes support status/date filters.
- Stable offset pagination is suitable for this demo. At very large table sizes, use cursor pagination, approximate counts and preaggregated KPI tables.
- Filesystem attachments are behind a storage boundary but require shared persistent disk for multiple API instances. Use S3 signed URLs, malware scanning and a retention policy before scaling horizontally.

## Known boundaries

This is a take-home implementation, not a claim of an audited enterprise deployment. Real marketplace authentication, webhooks, external backoff policies, payment processing, MFA/SSO, password recovery, warehouse shipping labels and multi-tenancy are outside scope. SLA deadlines use elapsed hours rather than business calendars. Metrics/tracing exporters, backup restoration drills and a managed secret store are deployment work.

The app supports an explicit development-only `LOCAL_WITHOUT_REDIS=true` mode with process-local caching/rate limits and SSE polling. It is disabled in production and must not be used to claim distributed rate limiting was verified. The local machine's Docker daemon stopped responding, so local PostgreSQL was used for the first verification run.
