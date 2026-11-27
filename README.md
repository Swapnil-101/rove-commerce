# ROVE Commerce Operations

A full-stack take-home implementation for operating a product catalog, inventory and orders across Amazon, Walmart, Shopify, eBay and Best Buy.

**Next.js App Router · React · TypeScript · NestJS · PostgreSQL · Prisma · Redis**

## Run locally

Requirements: Node **22.12+** (or supported Node 24), npm, Docker with Compose. PostgreSQL 16+ and Redis 7+ can also run natively.

```bash
cp .env.example .env
# Replace JWT_SECRET with a random value of at least 32 characters.
# Set a strong SEED_PASSWORD; this is used by every demo role.
npm ci
npm run infra:up
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

App: [http://127.0.0.1:3000](http://127.0.0.1:3000). Swagger: [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs). OpenAPI JSON: `/api/openapi.json`. API health: `/api/health`.

Set `WEB_ORIGIN` to the exact browser origin. In development, `http://127.0.0.1:3000` is additionally allowed. The Next.js proxy and server rendering use `API_INTERNAL_URL`; set it during both build and runtime when deploying.

### Current local machine

Docker's daemon became unresponsive during setup. An isolated native PostgreSQL instance was initialized under `/private/tmp/rove-postgres-20261127`, bound to `127.0.0.1:55433`. The ignored `.env` contains this local connection. It is separate from the supplied employer project. The normal Compose configuration remains portable and uses port 55432.

Redis is also running natively on `127.0.0.1:56380`, with its data under `/private/tmp/rove-redis-20261127`. Both PostgreSQL and Redis are active for the current local verification.

For an environment without Redis, explicitly set `LOCAL_WITHOUT_REDIS=true` for development only. This uses bounded process-local caching and rate limiting and 20-second update polling. It is **disabled in production**. Prefer Redis for production and CI.

## Demo credentials

The seed script requires `ENABLE_DEMO_SEED=true` and `SEED_PASSWORD` of at least 12 characters. It does not modify an existing seeded catalog. The supplied local demo password is **`RoveDemo2026!`**; change it before exposing a deployment.

| Role       | Email                  | Permissions                                                                 |
| ---------- | ---------------------- | --------------------------------------------------------------------------- |
| Admin      | `admin@rove.demo`      | All implemented operations                                                  |
| Operations | `operations@rove.demo` | Products, prices, listings, sync, orders, inventory, customers and support  |
| Support    | `support@rove.demo`    | Read business data; create customers and manage support tickets/attachments |
| Viewer     | `viewer@rove.demo`     | Read-only business data                                                     |

Every role can view/revoke **its own** sessions and read **its own** notifications. Backend guards enforce writes even when calling an API directly. User administration, SSO and multi-tenant access are not included.

Seed: 12 products, 24 variants, five marketplaces, three warehouses, 72 stock balances, 180 historical orders, 40 fictional customers, 18 tickets, notifications and activity records. Test suites create additional fixtures in isolated databases; browser workflows may add clearly named E2E records to the active demo.

## Functional scope

| Module                 | Implemented behavior                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication         | bcrypt passwords, JWT access cookies, digest-only rotating refresh tokens, replay detection, database-backed sessions, RBAC and device revocation       |
| Dashboard              | SQL-derived KPIs, revenue trend, marketplace contribution, date ranges, CSV export, latest orders, activity and live invalidation                       |
| Product information    | Product creation, descriptions, categories, variants/SKUs, attributes, integer prices, lifecycle status and HTTPS media metadata                        |
| Marketplaces           | Five connected mock stores, ten connector permissions each, published catalog snapshots, simulated purchases, idempotent order import and sync receipts |
| Orders                 | Idempotent creation, price snapshots, stock reservations, guarded workflow, optimistic versions, history and audit trail                                |
| Inventory              | Per-warehouse balances, opening stock, conditional reservations, adjustments, atomic transfers, movement ledger, expiry and low-stock alerts            |
| Support                | Customer tickets, priorities, elapsed-hour SLA deadlines, overdue states, resolution and protected file attachments                                     |
| Notifications/activity | Per-user notifications, read state and database audit records for business mutations                                                                    |
| Search                 | Products/SKUs, orders/customer identity and customers; bounded parameterized PostgreSQL search                                                          |

**Marketplace integrations are intentionally mocked.** All five stores start connected with all ten connector permissions. Syncs publish real local catalog data into persistent store snapshots and import fictional purchases into normal platform orders with stock reservations. No request is sent to Amazon, Walmart, Shopify, eBay or Best Buy. Platform roles remain enforced separately from connector permissions.

Open **Marketplaces → View store** to inspect listings, incoming orders, sync history and permissions. **Simulate order → Import orders** demonstrates the complete flow. For an existing demo database, run `npm run db:mock`; with the app running, `npm run demo:sync` syncs all five stores. See the [mock integration guide](docs/mock-marketplaces.md) for scopes, retry behavior and fixture details.

## Structure

```text
apps/
  api/src/modules/   Feature folders: DTOs, controllers, services and modules
  api/src/           Shared security, policies, configuration and infrastructure
  web/app/           App Router server pages, route groups and layouts
  web/components/    Reusable UI and feature views
  web/lib/           Typed API client, refresh coordination and query helpers
prisma/
  schema.prisma      Relational model
  migrations/        Reproducible schema, constraints and indexes
  seed.ts            Fictional demo fixtures
tests/               Unit, real-database integration and browser workflows
scripts/             Isolated test runner
docs/                Architecture, ER diagram, reference review and demo guide
.github/workflows/   CI and opt-in deployment workflow
```

Controllers validate transport input and enforce roles. Services own business rules and transaction boundaries. Prisma is the data access layer; an extra generic DAO abstraction would hide rather than improve the stock transaction. Shared infrastructure handles the database, caching and outbox audit writes.

## Architecture deliverables

- [High-level architecture, ER diagram and trade-offs](docs/architecture.md)
- [Review of the supplied reference architecture](docs/reference-analysis.md)
- [Demo recording guide](docs/demo-walkthrough.md) — automated recording: `output/demo/rove-commerce-walkthrough.webm` (6m 17s)
- [API conventions and endpoint reference](docs/api.md)
- [Connected mock marketplace guide](docs/mock-marketplaces.md)
- [Deployment handoff](docs/deployment.md)
- [Recorded verification and limits](docs/verification.md)
- Live Swagger/OpenAPI at `/api/docs` and `/api/openapi.json`

The implementation is independent of 2WheelR source. No employer code, private dependencies, production data or credentials are included. The local project was inspected read-only for architectural patterns.

## Test and verify

```bash
npm run typecheck
npm run test:unit
npm run test:integration
npm exec playwright install chromium
npm run test:e2e
npm run build
```

Integration tests create a random **temporary database**, migrate it, seed it, run a separate API on port 4010, and drop only that test database afterward. The local PostgreSQL user needs `CREATEDB` permission. The suite exercises concurrent reservations, rollback, RBAC, CSRF, idempotency, status transitions, transfer conservation, search, upload validation, sync jobs, refresh replay and revocation.

Browser tests cover all routes, product variants, support ticket creation/resolution, viewer restrictions, mobile overflow/navigation and serious/critical axe accessibility checks. Failure traces, screenshots and videos stay in ignored test-output folders. Unit tests cover order lifecycle, stock availability and SLA policy.

## Security and operations

See [architecture decisions](docs/architecture.md) for authentication, queue delivery semantics, caching and scaling boundaries. Environment secrets and uploads are ignored by Git. All mutations produce audit entries without storing sensitive request bodies. Production requires HTTPS for Secure cookies, PostgreSQL, Redis and persistent attachment storage.

Dependency verification reports **0 known vulnerabilities** for the current lockfile. Prisma and Vitest were upgraded, and the compatible `effect@3.22.1` transitive patch is pinned with an override. Explicit optional Rolldown bindings make macOS ARM and Linux x64 test installs reproducible despite npm’s optional-dependency issue. Re-run `npm audit` before submission.

## Deployment and submission

GitHub publication and cloud deployment are **deferred at the applicant's request**. No live public URL or successful remote CI/deployment is claimed. Deployment files and the workflow are provided for the later publishing step; Docker image execution still needs verification once Docker is healthy.

The automated video is local output and is ignored by Git. It predates the expanded connected-store screens; record a fresh walkthrough before submission. Upload it separately and add the final link when submitting.

Before submission, select a host, configure HTTPS and secrets, run migrations and the explicitly enabled demo seed, verify all four roles, record the walkthrough, and add the final live URL, repository URL and demo video link below.

| Deliverable                           | Status                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Local application                     | Implemented; verification recorded in `docs/verification.md`                                                                 |
| Architecture and database diagrams    | Included                                                                                                                     |
| Swagger API documentation             | Included                                                                                                                     |
| Sample data and four role credentials | Included                                                                                                                     |
| GitHub repository                     | Deferred                                                                                                                     |
| Public cloud URL and remote CI/CD run | Deferred                                                                                                                     |
| Demo video                            | Automated 6m 17s walkthrough in `output/demo/rove-commerce-walkthrough.webm`; applicant narration can be recorded separately |
