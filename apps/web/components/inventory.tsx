"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, History, MoveHorizontal, SlidersHorizontal } from "lucide-react";
import { api } from "@/lib/api";
import { useList, useSave } from "@/lib/hooks";
import { Page, Product, Stock, Warehouse, time } from "@/lib/types";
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
type Selection = { type: "adjust" | "transfer" | "history"; stock: Stock };
export function Inventory() {
  const list = useList<Stock>("inventory");
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS"].includes(user?.role || "");
  const [selected, setSelected] = useState<Selection | null>(null);
  const [create, setCreate] = useState(false);
  return (
    <>
      <Heading
        title="Inventory"
        description="Know what’s available, what’s reserved and what needs attention."
        action={
          writable && (
            <button className="button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              Opening balance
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
          statuses={["LOW"]}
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
                columns={[
                  {
                    label: "Product / SKU",
                    render: (s) => (
                      <div className="cell-stack">
                        <strong>{s.variant.product.name}</strong>
                        <small>
                          {s.variant.sku} · {s.variant.name}
                        </small>
                      </div>
                    ),
                  },
                  { label: "Warehouse", render: (s) => s.warehouse.name },
                  { label: "On hand", render: (s) => s.onHand },
                  {
                    label: "Reserved",
                    render: (s) => <span className="muted">{s.reserved}</span>,
                  },
                  {
                    label: "Available",
                    render: (s) => (
                      <strong
                        className={
                          s.onHand - s.reserved <= s.lowStockThreshold
                            ? "warning-text"
                            : "positive"
                        }
                      >
                        {s.onHand - s.reserved}
                      </strong>
                    ),
                  },
                  {
                    label: "Health",
                    render: (s) => (
                      <Badge
                        value={
                          s.onHand - s.reserved <= s.lowStockThreshold
                            ? "LOW"
                            : "ACTIVE"
                        }
                      />
                    ),
                  },
                  {
                    label: "Actions",
                    render: (s) => (
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          title="View stock movements"
                          aria-label={"View movements for " + s.variant.sku}
                          onClick={() =>
                            setSelected({ type: "history", stock: s })
                          }
                        >
                          <History size={17} />
                        </button>
                        {writable && (
                          <>
                            <button
                              className="icon-button"
                              title="Adjust stock"
                              aria-label={"Adjust stock for " + s.variant.sku}
                              onClick={() =>
                                setSelected({ type: "adjust", stock: s })
                              }
                            >
                              <SlidersHorizontal size={17} />
                            </button>
                            <button
                              className="icon-button"
                              title="Transfer stock"
                              aria-label={"Transfer stock for " + s.variant.sku}
                              onClick={() =>
                                setSelected({ type: "transfer", stock: s })
                              }
                            >
                              <MoveHorizontal size={17} />
                            </button>
                          </>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
      {selected && (
        <StockAction selection={selected} onClose={() => setSelected(null)} />
      )}
      {create && <OpeningBalance onClose={() => setCreate(false)} />}
    </>
  );
}
function StockAction({
  selection: { type, stock },
  onClose,
}: {
  selection: Selection;
  onClose: () => void;
}) {
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const { data: warehouses } = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => api<Warehouse[]>("/inventory/warehouses"),
  });
  const { data: movements, isPending } = useQuery({
    queryKey: ["inventory", "movements", stock.id],
    queryFn: () =>
      api<
        {
          id: string;
          type: string;
          quantity: number;
          reason: string;
          createdAt: string;
        }[]
      >("/inventory/" + stock.id + "/movements?limit=100"),
    enabled: type === "history",
  });
  const save = useSave(
    () =>
      api(
        type === "adjust"
          ? "/inventory/" + stock.id + "/adjust"
          : "/inventory/transfer",
        {
          method: "POST",
          body: JSON.stringify(
            type === "adjust"
              ? { quantity: Number(quantity), reason }
              : {
                  fromStockId: stock.id,
                  toWarehouseId:
                    warehouse ||
                    warehouses?.find((w) => w.id !== stock.warehouseId)?.id,
                  quantity: Number(quantity),
                  reason,
                },
          ),
        },
      ),
    type === "adjust" ? "Inventory adjusted" : "Inventory transferred",
    onClose,
  );
  return (
    <Modal
      title={
        type === "history"
          ? "Stock movements"
          : type === "adjust"
            ? "Adjust inventory"
            : "Transfer inventory"
      }
      onClose={onClose}
      wide={type === "history"}
    >
      <div className="cell-stack">
        <strong>{stock.variant.product.name}</strong>
        <small>
          {stock.variant.sku} · {stock.warehouse.name} ·{" "}
          {stock.onHand - stock.reserved} available
        </small>
      </div>
      {type === "history" ? (
        isPending ? (
          <Loading />
        ) : (
          <div style={{ marginTop: 20 }}>
            <Table
              items={movements || []}
              columns={[
                { label: "Type", render: (m) => <Badge value={m.type} /> },
                {
                  label: "Quantity",
                  render: (m) =>
                    m.quantity > 0 ? "+" + m.quantity : m.quantity,
                },
                { label: "Reason", render: (m) => m.reason },
                { label: "When", render: (m) => time(m.createdAt) },
              ]}
            />
            <p className="muted" style={{ marginTop: 12 }}>
              Showing the latest 100 movements. Reservation entries change
              reserved units; adjustments and shipments change on-hand units.
            </p>
          </div>
        )
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
          style={{ marginTop: 22 }}
        >
          {save.error && <ErrorBox error={save.error} />}
          {type === "transfer" && (
            <Field label="Destination warehouse">
              <select
                required
                value={
                  warehouse ||
                  warehouses?.find((w) => w.id !== stock.warehouseId)?.id ||
                  ""
                }
                onChange={(e) => setWarehouse(e.target.value)}
              >
                {warehouses
                  ?.filter((w) => w.id !== stock.warehouseId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} · {w.location}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <Field
            label={
              type === "adjust" ? "Quantity change" : "Quantity to transfer"
            }
            hint={
              type === "adjust"
                ? "Use a positive number to add stock or a negative number to remove it."
                : "Reserved units cannot be transferred."
            }
          >
            <input
              required
              type="number"
              min={type === "transfer" ? 1 : -1000000}
              max={
                type === "transfer" ? stock.onHand - stock.reserved : 1000000
              }
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
          <Field label="Reason">
            <textarea
              required
              minLength={5}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain this inventory movement…"
            />
          </Field>
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <Submit pending={save.isPending}>
              {type === "adjust" ? "Apply adjustment" : "Transfer stock"}
            </Submit>
          </div>
        </form>
      )}
    </Modal>
  );
}
function OpeningBalance({ onClose }: { onClose: () => void }) {
  const { data: products } = useQuery({
    queryKey: ["products", "options"],
    queryFn: () => api<Page<Product>>("/products?limit=100"),
  });
  const { data: warehouses } = useQuery({
    queryKey: ["warehouses"],
    queryFn: () => api<Warehouse[]>("/inventory/warehouses"),
  });
  const [variantId, setVariant] = useState("");
  const [warehouseId, setWarehouse] = useState("");
  const [quantity, setQuantity] = useState("0");
  const variants =
    products?.items.flatMap((p) =>
      p.variants.map((v) => ({ ...v, productName: p.name })),
    ) || [];
  const save = useSave(
    () =>
      api("/inventory", {
        method: "POST",
        body: JSON.stringify({
          variantId: variantId || variants[0]?.id,
          warehouseId: warehouseId || warehouses?.[0]?.id,
          onHand: Number(quantity),
          lowStockThreshold: 10,
        }),
      }),
    "Inventory balance created",
    onClose,
  );
  return (
    <Modal title="Create an opening balance" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        {save.error && <ErrorBox error={save.error} />}
        <Field label="Product variant">
          <select
            required
            value={variantId || variants[0]?.id || ""}
            onChange={(e) => setVariant(e.target.value)}
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.productName} · {v.sku}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Warehouse">
          <select
            required
            value={warehouseId || warehouses?.[0]?.id || ""}
            onChange={(e) => setWarehouse(e.target.value)}
          >
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Opening quantity">
          <input
            type="number"
            min={0}
            max={1000000}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </Field>
        <p className="muted">
          For an existing variant and warehouse balance, use an adjustment
          instead.
        </p>
        <div className="form-actions">
          <Submit pending={save.isPending}>Create balance</Submit>
        </div>
      </form>
    </Modal>
  );
}
