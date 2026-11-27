"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, RefreshCw, ShieldCheck, Store, ShoppingBag } from "lucide-react";
import { api } from "@/lib/api";
import { useSave } from "@/lib/hooks";
import { Marketplace, time } from "@/lib/types";
import { useUser } from "./providers";
import { Badge, ErrorBox, Heading, Loading } from "./ui";
import { StoreDetails, storePermissions } from "./marketplace-details";
export function Marketplaces() {
  const { data, error, isPending } = useQuery({
    queryKey: ["marketplaces"],
    queryFn: () => api<Marketplace[]>("/marketplaces"),
    refetchInterval: 2500,
  });
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS"].includes(user?.role || "");
  const [selected, setSelected] = useState<string | null>(null);
  const sync = useSave(
    (id: string) =>
      api(`/marketplaces/${id}/sync`, { method: "POST", body: "{}" }),
    "Sync queued. Catalog and incoming orders will update automatically.",
  );
  const current = data?.find((c) => c.id === selected);
  return (
    <>
      <Heading
        title="Marketplaces"
        description="Five connected stores. One catalog, one inventory and one order workflow."
      />
      <div className="info-banner">
        <Info size={18} />
        <div>
          <strong>Connected mock stores</strong>
          <p>
            Explore realistic store accounts, published listings and incoming
            orders. Every connector permission starts enabled. Data stays in
            this demo; no real marketplace credentials are needed.
          </p>
        </div>
      </div>
      {data && (
        <div className="connector-summary">
          <div>
            <Store size={19} />
            <span>
              <strong>
                {data.filter((c) => c.connectionStatus === "CONNECTED").length}{" "}
                / {data.length}
              </strong>{" "}
              connected stores
            </span>
          </div>
          <div>
            <ShieldCheck size={19} />
            <span>
              <strong>
                {data.reduce((n, c) => n + c.permissions.length, 0)} /{" "}
                {data.length * 10}
              </strong>{" "}
              permissions granted
            </span>
          </div>
          <div>
            <ShoppingBag size={19} />
            <span>
              <strong>{data.reduce((n, c) => n + c.pendingOrders, 0)}</strong>{" "}
              orders awaiting import
            </span>
          </div>
        </div>
      )}
      {sync.error && <ErrorBox error={sync.error} />}
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        <div className="market-grid">
          {data?.map((c) => {
            const busy = ["QUEUED", "SYNCING"].includes(c.syncStatus);
            const fullSync = [
              "CATALOG_WRITE",
              "PRICING_WRITE",
              "INVENTORY_WRITE",
              "ORDERS_READ",
              "ORDERS_WRITE",
              "CUSTOMERS_READ",
            ].every((p) => c.permissions.includes(p));
            return (
              <section className="market-card connected-market" key={c.id}>
                <div className="market-logo">
                  <i
                    className={"market-initial market-" + c.code.toLowerCase()}
                  >
                    {c.name[0]}
                  </i>
                  {c.name}
                  <span className="connection-mode">Mock</span>
                </div>
                <div className="market-connection-line">
                  <Badge value={c.connectionStatus} />
                  <span>{c.region} · USD</span>
                </div>
                <h3 className="market-account">
                  {c.accountName || "ROVE Demo Store"}
                </h3>
                <p className="seller-id">
                  {c.externalSellerId || "Mock account ready"}
                </p>
                <div className="market-meta">
                  <div>
                    <span>Listings</span>
                    <strong>{c._count.listings}</strong>
                  </div>
                  <div>
                    <span>Awaiting import</span>
                    <strong>{c.pendingOrders}</strong>
                  </div>
                  <div>
                    <span>Sync status</span>
                    <Badge value={c.syncStatus} />
                  </div>
                </div>
                <div className="store-permission-line">
                  <ShieldCheck size={15} />
                  <span>
                    {c.permissions.length === storePermissions.length
                      ? "All permissions enabled"
                      : `${c.permissions.length} of 10 permissions enabled`}
                  </span>
                </div>
                <p>
                  Last synced:{" "}
                  {c.lastSyncedAt ? time(c.lastSyncedAt) : "Not yet"}
                </p>
                {c.latestRun && (
                  <p className="last-sync-result">
                    Last run: {c.latestRun.published} published ·{" "}
                    {c.latestRun.imported} imported · {c.latestRun.failed}{" "}
                    failed
                  </p>
                )}
                {c.lastError && <div className="error-box">{c.lastError}</div>}
                <footer>
                  <button
                    className="button secondary"
                    onClick={() => setSelected(c.id)}
                  >
                    View store
                  </button>
                  {writable && (
                    <button
                      className="button"
                      disabled={
                        sync.isPending ||
                        busy ||
                        c.connectionStatus !== "CONNECTED" ||
                        !fullSync
                      }
                      onClick={() => sync.mutate(c.id)}
                    >
                      <RefreshCw size={14} className={busy ? "spin" : ""} />
                      {busy ? "Syncing…" : "Sync now"}
                    </button>
                  )}
                </footer>
                {writable && !fullSync && (
                  <p className="store-footnote">
                    An Admin can grant the permissions needed to sync this
                    store.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
      {current && (
        <StoreDetails
          channel={current}
          writable={writable}
          admin={user?.role === "ADMIN"}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
