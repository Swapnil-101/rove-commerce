# Suggested 7-minute demo

Use a clean demo database. Sign in as `admin@rove.demo`. Describe decisions in your own words and be prepared to change the code during review.

| Time      | Show                                      | Explain                                                                                                                                            |
| --------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:45 | Sign in and dashboard                     | One merchant, five channels, secure sessions; seeded data is fictional. Revenue definition and date ranges.                                        |
| 0:45–1:30 | Product catalog                           | Search a SKU, open a product, show two variants, edit a base price, add media.                                                                     |
| 1:30–2:15 | Marketplace cards and listings            | Mock adapter boundary, channel price and inventory caps, queue a sync and watch status change.                                                     |
| 2:15–3:20 | Inventory                                 | On-hand vs reserved vs available. Adjustment with reason, warehouse transfer, paired movement history, low-stock filter.                           |
| 3:20–4:30 | Create order and open it                  | Server-owned pricing, reservations, idempotency, confirmation, packing, shipping. Show history and explain cancellation releases stock.            |
| 4:30–5:15 | Customer support                          | Create a high-priority ticket, show SLA deadline, attach a small PNG/PDF, resolve the ticket.                                                      |
| 5:15–5:50 | Global search, notifications and activity | Search all three entity types; demonstrate a real write appearing in the audit timeline.                                                           |
| 5:50–6:20 | Viewer/support roles and sessions         | Role-specific buttons and API enforcement. Revoke an unused session.                                                                               |
| 6:20–7:00 | Swagger, diagrams and tests               | Explain serializable stock writes, retry/outbox trade-offs, one meaningful concurrent-order integration test and production deployment boundaries. |

Do not say the live deployment, CI run or real marketplace API integrations have been verified until they actually have. GitHub publication and cloud hosting were explicitly deferred by the applicant.
