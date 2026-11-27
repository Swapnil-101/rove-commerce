# Deployment handoff

Publishing is deferred. The following is configuration for a later deployment, not a record of a successful cloud rollout.

## Runtime topology

Run Next.js and the NestJS API as separate Node 22 services, with managed PostgreSQL and Redis. Route browser traffic over HTTPS to Next.js; keep the API and data stores on a private network. The Next.js build-time and runtime `API_INTERNAL_URL` must point at the API. The frontend forwards `/api/*` through that backend proxy.

`Dockerfile` has `api` and `web` targets. `docker-compose.production.yml` is a reference topology. The API image includes migration tooling for a one-off release task. It is deliberately not a minimal distroless image; the trade-off is reproducible migration/seed operations in this take-home.

## Configure secrets

Use the hosting platform's secret store for:

- `JWT_SECRET`: cryptographically random, at least 32 characters.
- `DATABASE_URL`: internal runtime connection, with TLS when required by the provider.
- `REDIS_URL`: internal authenticated connection; use TLS where supported.
- `WEB_ORIGIN`: exact public HTTPS origin, without a trailing path.
- `POSTGRES_PASSWORD` and `REDIS_PASSWORD` if using the supplied Compose data stores. URL-encode passwords when constructing connection strings.

Set `NODE_ENV=production`. Set `TRUST_PROXY=1` only when there is exactly one trusted reverse proxy between clients and the API. Do not publish the API, Redis or PostgreSQL ports directly. `LOCAL_WITHOUT_REDIS` has no effect in production.

## Database release

Use separate credentials for migrations and application runtime. The local development/test user can create temporary databases; production runtime credentials must not have `SUPERUSER` or `CREATEDB`.

1. Back up the database and establish restore procedures.
2. Apply `npm run db:migrate` as the migration owner. This requires permission to install `pg_trgm` and create indexes.
3. Grant a runtime role only the required schema/table permissions. `Activity`, `OrderHistory` and `InventoryMovement` should allow SELECT/INSERT, with no UPDATE/DELETE. Session, refresh-token, catalog, stock, order, support, notification and job tables need their implemented read/write operations.
4. Set the API's `DATABASE_URL` to the restricted runtime role. Confirm migrations never run on every API startup.
5. For the evaluation demo only, explicitly set `ENABLE_DEMO_SEED=true` and a strong `SEED_PASSWORD`, run the seed as the migration owner, then disable the seed flag. Share that password with the evaluator through the chosen submission channel.

The app never auto-seeds or auto-migrates at startup. Do not reseed real merchant data. A long-term deployment also needs a retention policy for sessions, consumed refresh tokens, jobs and audit records.

## Attachments

Mount durable storage at `UPLOAD_DIR`. The filesystem implementation is suitable for one API instance or shared storage. Before horizontal scaling, move attachment persistence to S3-compatible storage and introduce malware scanning, retention and signed downloads. Never serve the upload directory as public static content.

## CI/CD

The GitHub verification workflow provisions PostgreSQL/Redis, runs migrations and seed, type-checks, executes unit/integration/Playwright tests and builds both applications. The deployment workflow is manual, reuses verification, requires the `production` environment, and calls a configured `DEPLOY_HOOK_URL` secret. Configure the provider so that the hook deploys the intended Git revision; otherwise it may deploy the default branch rather than the manually selected workflow ref.

After the first actual deployment, verify cookie `Secure` flags, allowed origins, all four roles, session revocation, a complete order lifecycle, inventory transfer, attachment download, queue retry and SSE behavior behind the real reverse proxy. Then record the live URL and CI run in the submission README.

## Current verification limit

Local PostgreSQL, Redis and Node application checks have run. The Docker daemon did not respond, so Docker image startup, remote CI and cloud infrastructure remain unverified.
