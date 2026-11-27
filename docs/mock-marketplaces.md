# Connected mock marketplaces

Amazon, Walmart, Shopify, eBay and Best Buy each have a persistent demo store account, seller identifier, US/USD region and ten connector permissions. All five start connected with full connector access. No external credentials or network calls to real marketplaces are involved.

## Try it

1. Open Marketplaces. Every card shows connection state, granted permissions, listings, pending imports and the latest sync counts.
2. Choose **View store → Listings**. Compare configured prices/caps with the last published price and quantity. Edit an override and choose **Publish catalog** to see the store snapshot change.
3. Open **Incoming orders**. The fixtures include two purchases per store, with fictional customers and real local catalog SKUs. **Simulate order** generates an additional purchase in the mock store and reduces its advertised stock.
4. Choose **Import orders**, or use **Sync now** on the card for both order import and catalog publication. Imported purchases create customers and ordinary pending platform orders through the existing transactional reservation engine.
5. Follow a linked platform order to its history and reservations. Repeating a sync reuses the original order instead of reserving stock again.
6. **Sync history** shows who triggered each run, its scope, timestamps, published/imported/unchanged/failed counts and any errors.
7. **Permissions** shows all ten granted capabilities. An Admin can grant all, selectively revoke permissions or disconnect/reconnect a store. Operations can sync and manage allowed listing data; Support and Viewer remain read-only here.

## Permissions

| Permission      | Used for                                         |
| --------------- | ------------------------------------------------ |
| CATALOG_READ    | Inspect listing data                             |
| CATALOG_WRITE   | Publish catalog records                          |
| PRICING_READ    | Inspect published prices                         |
| PRICING_WRITE   | Set and publish channel prices                   |
| INVENTORY_READ  | Inspect published inventory                      |
| INVENTORY_WRITE | Set caps and publish available quantities        |
| ORDERS_READ     | Read incoming source orders                      |
| ORDERS_WRITE    | Import/acknowledge orders and simulate purchases |
| CUSTOMERS_READ  | Create linked customer records during import     |
| WEBHOOKS_MANAGE | Generate simulated incoming events               |

Connector grants and platform RBAC are independent checks. Granting every connector permission does not turn a Viewer into an Admin. Missing permissions return 403 before queuing work; disconnected stores return 409. Connection settings and overrides cannot change while a sync is queued/running.

## Sync and inventory behavior

- Scopes: ALL (default), CATALOG or ORDERS.
- ALL imports orders first, then publishes catalog snapshots so advertised inventory includes the new reservations.
- Published quantity is the lesser of total available stock and the channel cap. Draft/archived products publish zero available units with PAUSED status.
- Mock imports use current server-side channel prices. Quoted fixture totals are informational; these are simulated purchases, not payment settlement records.
- An external-order-derived idempotency key and unique source-order mapping prevent duplicate platform orders. If a worker crashes after creating an order but before linking its source record, retry finds and links that existing order.
- Invalid SKUs or insufficient stock mark that source order FAILED without blocking other orders. The run becomes PARTIAL. Correct the underlying data and sync again; already imported orders are skipped.
- Incoming orders arriving after a batch was read can wait for the next sync. Nothing is deleted by a sync or a fixture refresh.
- The worker retains its durable job lease, retry/backoff and dead-letter behavior. Exhausted job failures are also recorded in sync history.

## Fixtures and local commands

`npm run db:seed` includes mock store fixtures on a new database. `npm run db:mock` adds/refreshes store profiles and missing sample source orders in an existing demo, preserving permission changes, imported orders and existing published snapshots. Both fixture commands require explicit demo seeding to be enabled.

With the local app running, `npm run demo:sync` logs in as the seeded Admin, syncs all five fully authorized mock stores and logs out. It prints only counts, not credentials or customer details.

Persistence: Marketplace connection fields; Listing published snapshots; MockMarketplaceOrder source records linked to normal Order records; MarketplaceSyncRun receipts. The additive migrations preserve the existing catalog, orders and inventory.
