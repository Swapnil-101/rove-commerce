"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useSave } from "@/lib/hooks";
import {
  Listing,
  Marketplace,
  MarketplaceSyncRun,
  MockMarketplaceOrder,
  Page,
  label,
  money,
  time,
} from "@/lib/types";
import {
  Badge,
  ErrorBox,
  Field,
  Loading,
  Modal,
  Pagination,
  Submit,
  Table,
} from "./ui";

export const storePermissions = [
  [
    "CATALOG_READ",
    "Read catalog",
    "View the store’s published product catalog.",
  ],
  ["CATALOG_WRITE", "Publish catalog", "Create and update simulated listings."],
  ["PRICING_READ", "Read prices", "View prices published to this store."],
  ["PRICING_WRITE", "Update prices", "Apply channel-specific price overrides."],
  [
    "INVENTORY_READ",
    "Read inventory",
    "View the store’s advertised availability.",
  ],
  [
    "INVENTORY_WRITE",
    "Update inventory",
    "Publish available stock and inventory caps.",
  ],
  ["ORDERS_READ", "Read orders", "Receive incoming simulated store orders."],
  [
    "ORDERS_WRITE",
    "Manage orders",
    "Import orders and acknowledge them in the mock store.",
  ],
  [
    "CUSTOMERS_READ",
    "Read customers",
    "Create customer records for imported orders.",
  ],
  ["WEBHOOKS_MANAGE", "Simulate events", "Generate new incoming mock orders."],
] as const;
type Scope = "ALL" | "CATALOG" | "ORDERS";
export function StoreDetails({
  channel,
  writable,
  admin,
  onClose,
}: {
  channel: Marketplace;
  writable: boolean;
  admin: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState("Listings");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Listing | null>(null);
  const listings = useQuery({
    queryKey: ["marketplaces", "listings", channel.id, page],
    queryFn: () =>
      api<Page<Listing>>(`/marketplaces/${channel.id}/listings?page=${page}`),
    enabled: tab === "Listings",
    refetchInterval: 3000,
    retry: false,
  });
  const orders = useQuery({
    queryKey: ["marketplaces", "mock-orders", channel.id, page],
    queryFn: () =>
      api<Page<MockMarketplaceOrder>>(
        `/marketplaces/${channel.id}/mock-orders?page=${page}`,
      ),
    enabled: tab === "Incoming orders",
    refetchInterval: 3000,
    retry: false,
  });
  const runs = useQuery({
    queryKey: ["marketplaces", "sync-runs", channel.id, page],
    queryFn: () =>
      api<Page<MarketplaceSyncRun>>(
        `/marketplaces/${channel.id}/sync-runs?page=${page}`,
      ),
    enabled: tab === "Sync history",
    refetchInterval: 2000,
  });
  const sync = useSave(
    (scope: Scope) =>
      api(`/marketplaces/${channel.id}/sync`, {
        method: "POST",
        body: JSON.stringify({ scope }),
      }),
    "Store sync queued",
  );
  const simulate = useSave(
    () =>
      api(`/marketplaces/${channel.id}/mock-orders`, {
        method: "POST",
        body: "{}",
      }),
    "New mock order received. Import orders to reserve its inventory.",
  );
  const busy = ["QUEUED", "SYNCING"].includes(channel.syncStatus),
    connected = channel.connectionStatus === "CONNECTED";
  return (
    <Modal title={channel.name + " mock store"} onClose={onClose} wide>
      <div className="store-detail-heading">
        <div>
          <strong>{channel.accountName}</strong>
          <p>
            {channel.externalSellerId} · {channel.region} · USD
          </p>
        </div>
        <Badge value={channel.connectionStatus} />
      </div>
      <nav className="section-tabs store-tabs" aria-label="Store sections">
        {["Listings", "Incoming orders", "Sync history", "Permissions"].map(
          (name) => (
            <button
              type="button"
              key={name}
              className={tab === name ? "selected" : ""}
              aria-pressed={tab === name}
              onClick={() => {
                setTab(name);
                setPage(1);
                setEdit(null);
              }}
            >
              {name}
            </button>
          ),
        )}
      </nav>
      {(sync.error || simulate.error) && (
        <ErrorBox error={sync.error || simulate.error} />
      )}
      {tab === "Listings" &&
        (edit ? (
          <Override listing={edit} onDone={() => setEdit(null)} />
        ) : listings.isPending ? (
          <Loading />
        ) : listings.error ? (
          <ErrorBox error={listings.error} />
        ) : (
          listings.data && (
            <>
              <div className="store-tab-toolbar">
                <p>
                  Compare your configured values with the last published store
                  data.
                </p>
                {writable && (
                  <button
                    className="button secondary"
                    disabled={busy || !connected || sync.isPending}
                    onClick={() => sync.mutate("CATALOG")}
                  >
                    <RefreshCw size={14} />
                    Publish catalog
                  </button>
                )}
              </div>
              <Table
                items={listings.data.items}
                columns={[
                  {
                    label: "Product / SKU",
                    render: (l) => (
                      <div className="cell-stack">
                        <strong>{l.variant.product?.name}</strong>
                        <small>{l.variant.sku}</small>
                      </div>
                    ),
                  },
                  {
                    label: "Price",
                    render: (l) => (
                      <div className="cell-stack">
                        <strong>
                          {money(l.priceOverrideCents ?? l.variant.priceCents)}
                        </strong>
                        <small>
                          Published:{" "}
                          {l.publishedPriceCents === null
                            ? "Not yet"
                            : money(l.publishedPriceCents)}
                        </small>
                      </div>
                    ),
                  },
                  {
                    label: "Store stock",
                    render: (l) => (
                      <div className="cell-stack">
                        <strong>
                          {l.publishedInventory ?? "Not published"}
                        </strong>
                        <small>Cap: {l.inventoryOverride ?? "No cap"}</small>
                      </div>
                    ),
                  },
                  {
                    label: "Status",
                    render: (l) => <Badge value={l.syncStatus} />,
                  },
                  {
                    label: "Actions",
                    render: (l) =>
                      writable ? (
                        <button
                          className="text-link"
                          disabled={!connected}
                          onClick={() => setEdit(l)}
                        >
                          Edit overrides
                        </button>
                      ) : (
                        <span className="muted">Read only</span>
                      ),
                  },
                ]}
              />
              <Pagination data={listings.data} onPage={setPage} />
            </>
          )
        ))}
      {tab === "Incoming orders" && (
        <>
          <div className="store-tab-toolbar">
            <p>
              Mock store purchases become normal platform orders with stock
              reservations.
            </p>
            {writable && (
              <div className="store-tab-actions">
                <button
                  className="button secondary"
                  disabled={
                    busy ||
                    !connected ||
                    simulate.isPending ||
                    !channel.permissions.includes("WEBHOOKS_MANAGE") ||
                    !channel.permissions.includes("ORDERS_WRITE")
                  }
                  onClick={() => simulate.mutate(undefined)}
                >
                  <Plus size={14} />
                  Simulate order
                </button>
                <button
                  className="button"
                  disabled={busy || !connected || sync.isPending}
                  onClick={() => sync.mutate("ORDERS")}
                >
                  Import orders
                </button>
              </div>
            )}
          </div>
          {orders.isPending ? (
            <Loading />
          ) : orders.error ? (
            <ErrorBox error={orders.error} />
          ) : (
            orders.data && (
              <>
                <Table
                  items={orders.data.items}
                  columns={[
                    {
                      label: "Store order",
                      render: (o) => (
                        <div className="cell-stack">
                          <strong>{o.externalId}</strong>
                          <small>{time(o.placedAt)}</small>
                        </div>
                      ),
                    },
                    {
                      label: "Customer / items",
                      render: (o) => (
                        <div className="cell-stack">
                          <strong>{o.customerName}</strong>
                          <small>
                            {o.items
                              .map((i) => `${i.quantity} × ${i.sku}`)
                              .join(", ")}
                          </small>
                        </div>
                      ),
                    },
                    {
                      label: "Quoted total",
                      render: (o) => money(o.totalCents),
                    },
                    {
                      label: "Import",
                      render: (o) => (
                        <div className="cell-stack">
                          <Badge value={o.status} />
                          {o.error && (
                            <small className="import-error">{o.error}</small>
                          )}
                        </div>
                      ),
                    },
                    {
                      label: "Platform order",
                      render: (o) =>
                        o.localOrder ? (
                          <div className="cell-stack">
                            <Link
                              className="text-link"
                              href={
                                "/orders?q=" +
                                encodeURIComponent(o.localOrder.number)
                              }
                            >
                              {o.localOrder.number}
                            </Link>
                            <small>{label(o.localOrder.status)}</small>
                          </div>
                        ) : (
                          <span className="muted">Not imported</span>
                        ),
                    },
                  ]}
                />
                <Pagination data={orders.data} onPage={setPage} />
                <p className="store-footnote">
                  Mock imports use current channel prices. Repeated syncs keep
                  the same platform order and never reserve stock twice.
                </p>
              </>
            )
          )}
        </>
      )}
      {tab === "Sync history" &&
        (runs.isPending ? (
          <Loading />
        ) : runs.error ? (
          <ErrorBox error={runs.error} />
        ) : (
          runs.data && (
            <>
              <Table
                items={runs.data.items}
                columns={[
                  {
                    label: "Run",
                    render: (r) => (
                      <div className="cell-stack">
                        <strong>{time(r.createdAt)}</strong>
                        <small>
                          {r.actorName} · {label(r.scope)}
                        </small>
                      </div>
                    ),
                  },
                  {
                    label: "Status",
                    render: (r) => (
                      <div className="cell-stack">
                        <Badge value={r.status} />
                        {r.error && (
                          <small className="import-error">{r.error}</small>
                        )}
                      </div>
                    ),
                  },
                  { label: "Published", render: (r) => r.published },
                  { label: "Imported", render: (r) => r.imported },
                  { label: "Unchanged", render: (r) => r.skipped },
                  { label: "Failed", render: (r) => r.failed },
                ]}
              />
              <Pagination data={runs.data} onPage={setPage} />
            </>
          )
        ))}
      {tab === "Permissions" && (
        <Connection
          key={
            channel.id +
            channel.connectionStatus +
            channel.permissions.join(",")
          }
          channel={channel}
          admin={admin}
          busy={busy}
        />
      )}
    </Modal>
  );
}
function Connection({
  channel,
  admin,
  busy,
}: {
  channel: Marketplace;
  admin: boolean;
  busy: boolean;
}) {
  const [permissions, setPermissions] = useState(channel.permissions);
  const [connectionStatus, setStatus] = useState(channel.connectionStatus);
  const save = useSave(
    () =>
      api(`/marketplaces/${channel.id}/connection`, {
        method: "PATCH",
        body: JSON.stringify({ connectionStatus, permissions }),
      }),
    "Mock store connection updated",
  );
  return (
    <form
      className="connection-form"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <div className="permission-summary">
        <ShieldCheck size={22} />
        <div>
          <strong>
            {permissions.length} of 10 connector permissions enabled
          </strong>
          <p>
            These permissions control the simulated store connection. Your
            platform role still controls which actions you can perform.
          </p>
        </div>
      </div>
      <Field label="Connection status">
        <select
          disabled={!admin || busy}
          value={connectionStatus}
          onChange={(e) =>
            setStatus(e.target.value as Marketplace["connectionStatus"])
          }
        >
          <option value="CONNECTED">Connected</option>
          <option value="DISCONNECTED">Disconnected</option>
        </select>
      </Field>
      {admin && (
        <div className="permission-shortcuts">
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => setPermissions(storePermissions.map((p) => p[0]))}
          >
            Grant all permissions
          </button>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => setPermissions([])}
          >
            Clear permissions
          </button>
        </div>
      )}
      <div className="permission-grid">
        {storePermissions.map(([code, name, description]) => (
          <label key={code} className="permission-item">
            <input
              type="checkbox"
              checked={permissions.includes(code)}
              disabled={!admin || busy}
              onChange={(e) =>
                setPermissions((all) =>
                  e.target.checked
                    ? [...all, code]
                    : all.filter((p) => p !== code),
                )
              }
            />
            <span>
              <strong>{name}</strong>
              <small>{description}</small>
            </span>
          </label>
        ))}
      </div>
      {busy && (
        <p className="store-footnote">
          Connection settings unlock when the current sync finishes.
        </p>
      )}
      {!admin && (
        <p className="store-footnote">
          Only an Admin can change connector permissions.
        </p>
      )}
      {save.error && <ErrorBox error={save.error} />}
      {admin && (
        <div className="form-actions">
          <Submit pending={save.isPending || busy}>Save connection</Submit>
        </div>
      )}
    </form>
  );
}
function Override({
  listing,
  onDone,
}: {
  listing: Listing;
  onDone: () => void;
}) {
  const [price, setPrice] = useState(
    listing.priceOverrideCents === null
      ? ""
      : String(listing.priceOverrideCents / 100),
  );
  const [inventory, setInventory] = useState(
    listing.inventoryOverride === null ? "" : String(listing.inventoryOverride),
  );
  const save = useSave(
    () =>
      api("/marketplaces/listings/" + listing.id, {
        method: "PATCH",
        body: JSON.stringify({
          priceOverrideCents:
            price === "" ? null : Math.round(Number(price) * 100),
          inventoryOverride: inventory === "" ? null : Number(inventory),
        }),
      }),
    "Overrides saved. Publish the catalog to update this store.",
    onDone,
  );
  return (
    <form
      className="connection-form"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <h3>{listing.variant.sku}</h3>
      {save.error && <ErrorBox error={save.error} />}
      <Field
        label="Price override (USD)"
        hint={
          "Leave blank to use the base price of " +
          money(listing.variant.priceCents)
        }
      >
        <input
          type="number"
          min=".01"
          step=".01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </Field>
      <Field
        label="Inventory cap"
        hint="Leave blank for all available units. A cap can reduce advertised inventory, never increase actual stock."
      >
        <input
          type="number"
          min={0}
          max={1000000}
          value={inventory}
          onChange={(e) => setInventory(e.target.value)}
        />
      </Field>
      <div className="form-actions">
        <button type="button" className="button secondary" onClick={onDone}>
          Back to listings
        </button>
        <Submit pending={save.isPending} />
      </div>
    </form>
  );
}
