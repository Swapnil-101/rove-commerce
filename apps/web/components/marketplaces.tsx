"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { useSave } from "@/lib/hooks";
import { Listing, Marketplace, Page, money, time } from "@/lib/types";
import { useUser } from "./providers";
import {
  Badge,
  ErrorBox,
  Field,
  Heading,
  Loading,
  Modal,
  Pagination,
  Submit,
  Table,
} from "./ui";
export function Marketplaces() {
  const { data, error, isPending } = useQuery({
    queryKey: ["marketplaces"],
    queryFn: () => api<Marketplace[]>("/marketplaces"),
    refetchInterval: 5000,
  });
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS"].includes(user?.role || "");
  const [selected, setSelected] = useState<Marketplace | null>(null);
  const sync = useSave(
    (id: string) =>
      api("/marketplaces/" + id + "/sync", { method: "POST", body: "{}" }),
    "Sync queued. Status will update automatically.",
  );
  return (
    <>
      <Heading
        title="Marketplaces"
        description="Keep your catalog, pricing and availability connected across channels."
      />
      <div className="info-banner">
        <Info size={18} />
        <div>
          <strong>Simulated integrations</strong>
          <p>
            All five adapters run in mock mode. Sync jobs process real catalog
            records locally; no external marketplace accounts or credentials are
            used.
          </p>
        </div>
      </div>
      {sync.error && <ErrorBox error={sync.error} />}
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        <div className="market-grid">
          {data?.map((c) => (
            <section className="market-card" key={c.id}>
              <div className="market-logo">
                <i>{c.name[0]}</i>
                {c.name}
                <span className="connection-mode">Mock</span>
              </div>
              <p>
                {c.code === "AMAZON"
                  ? "Your catalog on the world’s largest marketplace."
                  : c.code === "SHOPIFY"
                    ? "Your direct-to-customer storefront."
                    : "Reach customers through your " + c.name + " catalog."}
              </p>
              <div className="market-meta">
                <div>
                  <span>Listings</span>
                  <strong>{c._count.listings}</strong>
                </div>
                <div>
                  <span>Orders</span>
                  <strong>{c._count.orders}</strong>
                </div>
                <div>
                  <span>Sync status</span>
                  <Badge value={c.syncStatus} />
                </div>
              </div>
              <p>
                Last synced: {c.lastSyncedAt ? time(c.lastSyncedAt) : "Never"}
              </p>
              {c.lastError && <div className="error-box">{c.lastError}</div>}
              <footer>
                <button
                  className="button secondary"
                  onClick={() => setSelected(c)}
                >
                  View listings
                </button>
                {writable && (
                  <button
                    className="button"
                    disabled={
                      sync.isPending ||
                      ["QUEUED", "SYNCING"].includes(c.syncStatus)
                    }
                    onClick={() => sync.mutate(c.id)}
                  >
                    <RefreshCw
                      size={14}
                      className={
                        ["QUEUED", "SYNCING"].includes(c.syncStatus)
                          ? "spin"
                          : ""
                      }
                    />
                    Sync now
                  </button>
                )}
              </footer>
            </section>
          ))}
        </div>
      )}
      {selected && (
        <Listings
          marketplace={selected}
          writable={writable}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function Listings({
  marketplace,
  writable,
  onClose,
}: {
  marketplace: Marketplace;
  writable: boolean;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Listing | null>(null);
  const { data, error, isPending } = useQuery({
    queryKey: ["marketplaces", "listings", marketplace.id, page],
    queryFn: () =>
      api<Page<Listing>>(
        "/marketplaces/" + marketplace.id + "/listings?page=" + page,
      ),
  });
  return (
    <Modal title={marketplace.name + " listings"} onClose={onClose} wide>
      {edit ? (
        <Override listing={edit} onDone={() => setEdit(null)} />
      ) : isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        data && (
          <>
            <p className="muted" style={{ marginBottom: 18 }}>
              Channel overrides are independent from base prices. Inventory
              overrides cap published availability.
            </p>
            <Table
              items={data.items}
              columns={[
                {
                  label: "SKU",
                  render: (l) => (
                    <div className="cell-stack">
                      <strong>{l.variant.sku}</strong>
                      <small>{l.variant.product?.name}</small>
                    </div>
                  ),
                },
                {
                  label: "Price",
                  render: (l) =>
                    money(l.priceOverrideCents ?? l.variant.priceCents),
                },
                {
                  label: "Override cap",
                  render: (l) => l.inventoryOverride ?? "No cap",
                },
                {
                  label: "Status",
                  render: (l) => <Badge value={l.syncStatus} />,
                },
                {
                  label: "Actions",
                  render: (l) =>
                    writable ? (
                      <button className="text-link" onClick={() => setEdit(l)}>
                        Edit overrides
                      </button>
                    ) : (
                      <span className="muted">Read only</span>
                    ),
                },
              ]}
            />
            <Pagination data={data} onPage={setPage} />
          </>
        )
      )}
    </Modal>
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
    "Overrides saved. Run a sync to publish them.",
    onDone,
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <h3 style={{ marginBottom: 18 }}>{listing.variant.sku}</h3>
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
        hint="Leave blank to publish all available inventory. Cannot increase actual stock."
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
