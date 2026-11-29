# Deployment handoff

The backend uses Render and the hosted PostgreSQL database uses Neon. The frontend can run as a separate Render Node web service using the settings below. Each deployment still needs the verification steps in this document.

## Frontend on Render

### Existing frontend service using Docker

If the frontend service already uses Docker, set its **Dockerfile Path** to `./Dockerfile.web`, **Docker Build Context** to `.`, **Root Directory** to blank, and **Docker Command** to blank. The default `./Dockerfile` builds the backend; adding backend secrets to a frontend service does not select the frontend application.

Set `API_INTERNAL_URL=https://rove-api.onrender.com` on this frontend service. Render makes Docker service environment variables available as build arguments, and the frontend Dockerfile builds that URL into the `/api` proxy. The Dockerfile defaults to the current Render API URL if no override is supplied. The image uses an unprivileged Node user and contains the prepared Next.js standalone server and static assets. Render supplies `PORT` at runtime.

Push and merge this file into the deployment branch, then deploy that latest commit. Use `/login` as the frontend health check. Once the service has an HTTPS URL, set the backend's `WEB_ORIGIN` to that actual frontend origin and redeploy the backend before testing sign-in.

### New frontend service using Node

Create a **new Web Service** from this repository, keeping the existing backend service. Select **Node** as the runtime, even if Render detects the repository's Dockerfile. That Dockerfile defaults to the backend.

| Setting           | Value                                              |
| ----------------- | -------------------------------------------------- |
| Name              | `rove-web`                                         |
| Branch            | `main`, after merging the deployment changes       |
| Runtime           | Node                                               |
| Root directory    | Leave blank; install from the workspace root       |
| Build command     | `npm ci --include=dev && npm run build:web:render` |
| Start command     | `npm run start:web:render`                         |
| Health check path | `/login`                                           |

Set these environment variables on the **frontend**:

```dotenv
NODE_VERSION=22.20.0
NODE_ENV=production
HOSTNAME=0.0.0.0
API_INTERNAL_URL=https://rove-api.onrender.com
```

Render supplies `PORT`. `API_INTERNAL_URL` must be available during both build and runtime, without `/api` or a trailing slash. The frontend does not need database, Redis or JWT secrets. The build helper copies static assets and an optional public directory into Next.js's traced standalone server.

Once Render assigns the frontend's actual HTTPS URL, update the **backend** service's `WEB_ORIGIN` to that exact origin and redeploy the backend. Then verify sign-in, secure cookies and authenticated requests through the frontend's `/api` proxy. Set frontend auto-deploy to **After CI Checks Pass** if desired.

Both Free web services share Render's workspace allowance of 750 running instance hours per month, and sleep when idle. This is suitable for an assignment demo; two continuously running services would exceed that allowance. Uploaded support files still need persistent external storage to survive backend restarts.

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
