# Architecture review of the supplied reference

Read-only review of the local 2WheelR checkout. No employer source files, credentials, database contents or private packages are included in this repository.

## Observed patterns

- `backend/src/app/app.module.ts`: a NestJS application composed of feature modules, with shared infrastructure from a private common library.
- Pricing feature: controllers delegate to services; services coordinate domain work and DAOs persist it. DTOs and constants are local to each feature.
- Shared auth guard: JWT verification, active-session checks and role/resource permissions. Organization context is part of the larger application.
- Shared cache interceptor: GET response caching, entity hydration and cache generations for invalidation.
- Backend socket feature: real-time events to clients.
- CentR: React/Vite, service modules, Axios interceptors, TanStack Query and a private reusable component library.

## Application to this assignment

Keep feature modules, dependency injection, service-owned business rules, DTO validation, shared guards, bounded pagination and explicit invalidation. Replace TypeORM with the required Prisma; replace Vite with Next.js App Router; create an independent UI library. No runtime dependency on private Bitbucket packages.

Prefer a modular monolith for this size of system: stock reservations and order creation need one PostgreSQL transaction. Redis is an optimization and event transport, never the source of truth. Use an atomic PostgreSQL job/outbox table for durable sync and notification work, with retries and leases. Use SSE for the one-way dashboard update stream.

Changes made deliberately: browser tokens are HttpOnly cookies instead of localStorage; refresh rotation and replay detection; server-side role checks; bounded request bodies; explicit allowed origins; integer money; database constraints against negative or over-reserved stock. A single merchant owns multiple marketplaces; tenant separation is outside this brief.

The reference has much broader business scope. Reproducing all its abstractions, dynamic joins and licensing would add complexity without helping this assignment.
