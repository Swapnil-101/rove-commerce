"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useList, useSave } from "@/lib/hooks";
import {
  Customer,
  Marketplace,
  Order,
  Page,
  Stock,
  label,
  money,
  time,
} from "@/lib/types";
import { useUser } from "./providers";
import {
  Badge,
  ErrorBox,
  Field,
  FilterBar,
  Heading,
  Loading,
  Modal,
  Pagination,
  Submit,
  Table,
} from "./ui";
const next: Record<string, string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
export function Orders() {
  const list = useList<Order>("orders");
  const [selected, setSelected] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS"].includes(user?.role || "");
  return (
    <>
      <Heading
        title="Orders"
        description="Follow every order from reservation to delivery."
        action={
          writable && (
            <button className="button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              Create order
            </button>
          )
        }
      />
      <section className="panel">
        <FilterBar
          search={list.q}
          onSearch={list.setQ}
          status={list.status}
          onStatus={list.setStatus}
          statuses={Object.keys(next)}
        />
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorBox error={list.error} />
        ) : (
          list.data && (
            <>
              <Table
                items={list.data.items}
                onRow={(o) => setSelected(o.id)}
                columns={[
                  {
                    label: "Order",
                    render: (o) => (
                      <span className="text-link">{o.number}</span>
                    ),
                  },
                  {
                    label: "Customer",
                    render: (o) => (
                      <div className="cell-stack">
                        <strong>{o.customer.name}</strong>
                        <small>{o.customer.email}</small>
                      </div>
                    ),
                  },
                  { label: "Marketplace", render: (o) => o.marketplace.name },
                  { label: "Placed", render: (o) => time(o.createdAt) },
                  {
                    label: "Status",
                    render: (o) => <Badge value={o.status} />,
                  },
                  {
                    label: "Total",
                    className: "align-right",
                    render: (o) => money(o.totalCents),
                  },
                ]}
              />
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
      {selected && (
        <OrderDetail
          id={selected}
          writable={writable}
          onClose={() => setSelected(null)}
        />
      )}
      {create && <CreateOrder onClose={() => setCreate(false)} />}
    </>
  );
}
function OrderDetail({
  id,
  writable,
  onClose,
}: {
  id: string;
  writable: boolean;
  onClose: () => void;
}) {
  const { data, error, isPending } = useQuery({
    queryKey: ["orders", "detail", id],
    queryFn: () => api<Order>("/orders/" + id),
  });
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const save = useSave(
    () =>
      api("/orders/" + id + "/status", {
        method: "PATCH",
        body: JSON.stringify({
          status: status || next[data!.status]?.[0],
          version: data!.version,
          note,
        }),
      }),
    "Order status updated",
    () => {
      setStatus("");
      setNote("");
    },
  );
  return (
    <Modal title={data?.number || "Order details"} onClose={onClose} wide>
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        data && (
          <>
            <div className="item-row">
              <Badge value={data.status} />
              <strong>{money(data.totalCents)}</strong>
            </div>
            <div className="detail-grid">
              <div>
                <span>Customer</span>
                <strong>{data.customer.name}</strong>
                <p className="muted">{data.customer.email}</p>
              </div>
              <div>
                <span>Marketplace</span>
                <strong>{data.marketplace.name}</strong>
              </div>
              <div>
                <span>Placed</span>
                <strong>{time(data.createdAt)}</strong>
              </div>
              <div>
                <span>Order version</span>
                <strong>{data.version}</strong>
              </div>
            </div>
            <div className="detail-section">
              <h3>Items</h3>
              <Table
                items={data.items || []}
                columns={[
                  {
                    label: "Item",
                    render: (i) => (
                      <div className="cell-stack">
                        <strong>{i.variant.product?.name}</strong>
                        <small>{i.variant.sku}</small>
                      </div>
                    ),
                  },
                  { label: "Quantity", render: (i) => i.quantity },
                  {
                    label: "Unit price",
                    render: (i) => money(i.unitPriceCents),
                  },
                  {
                    label: "Total",
                    render: (i) => money(i.quantity * i.unitPriceCents),
                  },
                ]}
              />
            </div>
            {writable && !!next[data.status]?.length && (
              <form
                className="detail-section"
                onSubmit={(e) => {
                  e.preventDefault();
                  save.mutate(undefined);
                }}
              >
                <h3>Move this order forward</h3>
                {save.error && <ErrorBox error={save.error} />}
                <div className="form-grid">
                  <Field label="Next status">
                    <select
                      value={status || next[data.status][0]}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      {next[data.status].map((s) => (
                        <option key={s} value={s}>
                          {label(s)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Note (optional)">
                    <input
                      maxLength={1000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add context for your team"
                    />
                  </Field>
                </div>
                <Submit pending={save.isPending}>Update order</Submit>
              </form>
            )}
            <div className="detail-section">
              <h3>Status history</h3>
              <div className="mini-timeline">
                {data.history?.map((h) => (
                  <div key={h.id}>
                    <span className="timeline-dot" />
                    <div>
                      <Badge value={h.toStatus} />
                      <p>{h.note}</p>
                      <small>{time(h.createdAt)}</small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="detail-section">
              <h3>Stock reservations</h3>
              {data.reservations?.map((r) => (
                <p key={r.id} className="muted">
                  {r.quantity} units · {r.stock.warehouse.name} ·{" "}
                  {label(r.state)}
                </p>
              ))}
            </div>
          </>
        )
      )}
    </Modal>
  );
}
function CreateOrder({ onClose }: { onClose: () => void }) {
  const { data: customers } = useQuery({
    queryKey: ["customers", "options"],
    queryFn: () => api<Page<Customer>>("/customers?limit=100"),
  });
  const { data: channels } = useQuery({
    queryKey: ["marketplaces"],
    queryFn: () => api<Marketplace[]>("/marketplaces"),
  });
  const { data: inventory } = useQuery({
    queryKey: ["inventory", "options"],
    queryFn: () => api<Page<Stock>>("/inventory?limit=100"),
  });
  const [customer, setCustomer] = useState("");
  const [channel, setChannel] = useState("");
  const [items, setItems] = useState([{ stockId: "", quantity: 1 }]);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const save = useSave(
    () =>
      api("/orders", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          customerId: customer || customers?.items[0]?.id,
          marketplaceId: channel || channels?.[0]?.id,
          items,
        }),
      }),
    "Order created and stock reserved",
    onClose,
  );
  const available =
    inventory?.items.filter(
      (s) => s.onHand > s.reserved && s.variant.product.status === "ACTIVE",
    ) || [];
  return (
    <Modal title="Create an order" onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        {save.error && <ErrorBox error={save.error} />}
        <div className="form-grid">
          <Field label="Customer">
            <select
              required
              value={customer || customers?.items[0]?.id || ""}
              onChange={(e) => setCustomer(e.target.value)}
            >
              {customers?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.email}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Marketplace">
            <select
              required
              value={channel || channels?.[0]?.id || ""}
              onChange={(e) => setChannel(e.target.value)}
            >
              {channels
                ?.filter((c) => c.enabled)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
        </div>
        <h3>Order items</h3>
        <div className="item-list">
          {items.map((item, index) => (
            <div key={index}>
              <Field label="Product / warehouse">
                <select
                  required
                  value={item.stockId}
                  onChange={(e) =>
                    setItems((all) =>
                      all.map((a, i) =>
                        i === index ? { ...a, stockId: e.target.value } : a,
                      ),
                    )
                  }
                >
                  <option value="">Choose available inventory</option>
                  {available.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.variant.sku} · {s.variant.product.name} ·{" "}
                      {s.warehouse.name} ({s.onHand - s.reserved} available)
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Quantity">
                <input
                  type="number"
                  required
                  min={1}
                  max={
                    available.find((s) => s.id === item.stockId)
                      ? available.find((s) => s.id === item.stockId)!.onHand -
                        available.find((s) => s.id === item.stockId)!.reserved
                      : 10000
                  }
                  value={item.quantity}
                  onChange={(e) =>
                    setItems((all) =>
                      all.map((a, i) =>
                        i === index
                          ? { ...a, quantity: Number(e.target.value) }
                          : a,
                      ),
                    )
                  }
                />
              </Field>
              {items.length > 1 && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() =>
                    setItems((all) => all.filter((_, i) => i !== index))
                  }
                >
                  Remove item
                </button>
              )}
            </div>
          ))}
        </div>
        {items.length < 30 && (
          <button
            type="button"
            className="button secondary"
            style={{ marginTop: 12 }}
            onClick={() =>
              setItems((all) => [...all, { stockId: "", quantity: 1 }])
            }
          >
            <Plus size={15} />
            Add item
          </button>
        )}
        <p className="muted" style={{ marginTop: 15 }}>
          Prices use marketplace overrides where set. Inventory is reserved for
          30 minutes until confirmation.
        </p>
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <Submit pending={save.isPending}>Create & reserve stock</Submit>
        </div>
      </form>
    </Modal>
  );
}
