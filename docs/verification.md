# Local verification — 27 November 2026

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
