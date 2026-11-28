# Verification

## Assignment review - 28 November 2026

Compared the local implementation with the functional modules and technical expectations on page 2 of the supplied ROVE Internal System assignment PDF. The submission directions in the PDF were reviewed as requirements; no publication, deployment or email was performed.

The application implements the nine requested functional modules as a local, single-merchant platform. It still needs the external submission deliverables listed below before the assignment is complete. The checks below establish specific local behaviors, not a certification of production security or scalability.

| Requirement                   | Backend and frontend evidence                                                                                                                      | Assessment                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Authentication                | JWT access cookies, rotating refresh tokens, replay detection, database sessions, guards; login, role-dependent controls and session revocation UI | Implemented; role enforcement and revocation tested                                       |
| Dashboard                     | Database-derived metrics, date ranges, lazy-loaded charts, Redis invalidation and authenticated SSE                                                | Implemented; dashboard, accessibility and date-range data checked                         |
| Product information           | Categories, variant attributes, integer prices, lifecycle status and HTTPS media references; product creation/detail/edit and price/media forms    | Implemented; media stores external URLs rather than uploaded product images               |
| Marketplace integration layer | Five mock connectors, persisted listings, scoped background syncs, price/stock overrides, imports and sync history UI                              | Implemented as a simulation; no live marketplace APIs or real credentials                 |
| Order processing              | Atomic reservations, idempotency, optimistic versions, price snapshots, guarded transitions and history; order creation and fulfillment UI         | Implemented; concurrency, rollback, cancellation and fulfillment tested                   |
| Inventory engine              | Opening balances, adjustments, transfers, reservations, movement ledger and low-stock jobs; searchable balances and movement controls              | Implemented; transfer conservation and low-stock opening alerts tested                    |
| Support                       | Priority-based elapsed-hour SLA deadlines, resolution, authenticated validated attachments; ticket forms and upload/download UI                    | Implemented; SLA is a deadline on the ticket, without a first-response conversation model |
| Notifications and activity    | Per-user notifications/read state, transactional audit records, background low-stock delivery; notification center and activity timeline           | Implemented; cross-user read-state protection tested                                      |
| Global search                 | Bounded parameterized queries across products/SKUs, orders/customers and customer records; linked search dialog                                    | Implemented; same-page result navigation corrected during review                          |

The requested Next.js App Router, React, TypeScript, NestJS, PostgreSQL and Prisma stack is present. Migrations include relational constraints and indexes. The API uses validation, Helmet, role guards, origin checks and Redis-backed rate limits. List endpoints are paginated; dashboard results are cached; charts load separately; PostgreSQL jobs use leases, retries and `SKIP LOCKED`. Architecture/ER diagrams, Swagger/OpenAPI, a technical README and staged local Git commits are present.

### Corrections made during this review

- Removed repeated page subtitles, login marketing/demo-role instructions, sidebar environment/developer links, footer slogans and authentication implementation explanations. Kept field constraints, session-revocation guidance, reservation timing and visible mock-store labels.
- Fixed the support file input being remounted after file selection. Its required field could otherwise become empty before submission. Successful uploads now reset the same input explicitly; browser coverage selects and uploads two files and downloads the stored bytes.
- Added the missing low-stock job when a newly created opening balance is already at or below its threshold. A real-database regression test checks delivery and role scope.
- Added missing shared invalidation after product media and support attachment writes, so other open clients receive the change event.
- Made list search state follow query-string changes during client navigation, including selecting a global-search result while already viewing that module.
- Updated the README's stale native-service setup to the current Compose ports: PostgreSQL 55432 and Redis 56379.

### Remaining submission and production work

1. **Public deployment and CI/CD:** local Git history and workflows exist, but no Git remote or live cloud URL is configured here. Configure hosting/secrets, execute the deployment pipeline and verify the public HTTPS application. Full application Docker images remain unverified; the local PostgreSQL 16 and Redis 7 containers are healthy and were used for this review.
2. **Demo video:** the previous 6m 17s local recording predates later marketplace screens and this UI cleanup. Record a current 5-10 minute walkthrough and provide its final share link.
3. **Connector scope:** keep the simulated integration assumption explicit in the README and submission. Real marketplace connections would require vendor credentials and actual adapters; the brief does not supply those credentials.
4. **Larger datasets:** order/support customer selectors, the order stock selector and the opening-balance product selector load only the first 100 records. Paginated searchable selectors are needed for larger catalogs. Product media currently uses external HTTPS links rather than an image library/editor.
5. **Operational verification:** complete realistic load testing, deployment monitoring/backups, persistent attachment-storage verification and a separate security review before production use.
6. **Browser test isolation:** browser tests currently reuse a running development instance and add named E2E fixtures to its database. Rapid repeated runs can exhaust its IP-based request/login quotas. Use a dedicated E2E environment/database for repeatable CI and avoid sharing those counters with a person using the demo.

### Checks for this review

TypeScript checks, the production API/frontend build, 5 unit tests and 30 real-database integration tests passed. All 12 browser workflows passed across the initial run and a focused rerun, including the new repeated attachment upload/download regression, same-page search navigation, a persisted price update, mobile overflow/navigation and serious/critical axe accessibility checks. The initial browser run hit HTTP 429 in three checks; after the existing rate-limit windows expired, all three and the strengthened search/price checks passed. No security middleware or rate-limit counters were disabled or cleared. The integration runner created and removed its own isolated PostgreSQL database; browser fixtures remain named E2E records in the local demo.

Additional authenticated checks confirmed dashboard trend lengths for the 7-, 30- and 90-day ranges. Desktop/mobile screenshots of the cleaned login and dashboard, plus desktop marketplace/account views, were inspected. No browser runtime page errors occurred during that visual review. Screenshots are stored in ignored `output/review/`.

## Historical verification - 27 November 2026

| Check                                                               | Result                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| TypeScript, API and frontend                                        | Passed                                                                   |
| Next.js production build                                            | Passed                                                                   |
| NestJS production compilation                                       | Passed                                                                   |
| Unit tests                                                          | 5 passed                                                                 |
| Real PostgreSQL integration tests                                   | 29 passed                                                                |
| Browser workflow checks                                             | 11 passed, including mock purchase import and current-session revocation |
| axe serious/critical WCAG checks on dashboard and store permissions | Passed                                                                   |
| Mobile overflow and navigation at 390 × 844                         | Passed                                                                   |
| Dependency audit                                                    | 0 known vulnerabilities                                                  |
| Docker Compose and GitHub workflow YAML                             | Parsed successfully                                                      |
| Secrets, uploads and test/video output ignored by Git               | Confirmed                                                                |
| Desktop/mobile screenshots and OpenAPI export                       | Captured                                                                 |

The database suite provisions a fresh random database, applies the actual migration, loads fictional fixtures and starts the compiled API. It uses real Redis with a unique namespace. The temporary database and attachment directory are deleted afterward.

Important cases: simultaneous orders cannot oversell; failed multi-item orders roll back; concurrent same-key submissions reserve once; reserved stock cannot be removed/transferred; stale status versions fail; cancellation releases stock; transfers conserve stock; cross-site mutations and unauthorized role writes fail; refresh replay revokes sessions; attachment downloads require auth; notification read state is user-scoped.

Browser checks exercise all module routes, global search, product variants, viewer restrictions, support creation/resolution, the full pending-to-delivered workflow, inventory adjustment/history, responsive navigation and accessibility.

Mock integration checks cover five connected accounts with all ten connector grants, actual published price/cap snapshots, single-reservation order imports and repeated sync idempotency, connector-scope enforcement independent of RBAC, disconnect/reconnect, and partial import failure recovery. Browser checks simulate a purchase, import it and follow its normal platform-order link. Total: **45 tests passed** (5 unit, 29 integration, 11 browser).

Repeated local walkthrough runs exhausted the existing login limiter. Only the private demo login counter was cleared before the successful complete browser run; security middleware remained enabled. The demo sync script respects short Retry-After responses and polls at a bounded interval.

## Local runtime

- Node 22.20.0, Next.js 16.4.6, Prisma 7.10.1, NestJS 11.
- Native PostgreSQL **14.18**, private loopback port 55433.
- Native Redis **8.12.0**, private loopback port 56380.

Compose and CI target PostgreSQL 16 and Redis 7. Those container versions have not run successfully on this machine because Docker did not respond. Local results above refer to the native versions.

## Verification limits

- GitHub publication, remote CI and public hosting: deferred by the applicant.
- Docker image startup: unverified locally.
- Marketplace adapters: intentional mocks; no external marketplace API calls.
- Security: implementation checks and dependency audit, not an independent penetration test.
- Performance: caching, query limits and integrity checks; no production traffic/load benchmark is claimed.
- Video: automated local walkthrough, separate from an applicant-narrated presentation.

Review `architecture.md`, `api.md` and `deployment.md` for assumptions and production handoff details.

Automated video verified with FFmpeg: **6 minutes 17.6 seconds**, VP9 WebM, 1440 × 960, 25 fps. This earlier recording predates the expanded mock-store screens; fresh screenshots capture the current marketplace module.
