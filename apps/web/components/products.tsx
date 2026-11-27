"use client";
import { FormEvent, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useList, useSave } from "@/lib/hooks";
import { Category, Product, money, label } from "@/lib/types";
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
export function Products() {
  const list = useList<Product>("products");
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS"].includes(user?.role || "");
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <Heading
        title="Product catalog"
        description="One source of truth for every product, variant and price."
        action={
          writable && (
            <button className="button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              Add product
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
          statuses={["ACTIVE", "DRAFT", "ARCHIVED"]}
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
                onRow={(p) => setSelected(p.id)}
                columns={[
                  {
                    label: "Product",
                    render: (p) => (
                      <div className="product-cell">
                        <span className="product-thumb">
                          <Package size={23} />
                        </span>
                        <div className="cell-stack">
                          <strong>{p.name}</strong>
                          <small>{p.variants[0]?.sku || "No SKU"}</small>
                        </div>
                      </div>
                    ),
                  },
                  { label: "Category", render: (p) => p.category.name },
                  { label: "Variants", render: (p) => p.variants.length },
                  {
                    label: "Base price",
                    render: (p) =>
                      money(Math.min(...p.variants.map((v) => v.priceCents))),
                  },
                  {
                    label: "Available",
                    render: (p) =>
                      p.variants
                        .reduce(
                          (n, v) =>
                            n +
                            (v.stocks || []).reduce(
                              (s, t) => s + t.onHand - t.reserved,
                              0,
                            ),
                          0,
                        )
                        .toLocaleString(),
                  },
                  {
                    label: "Status",
                    render: (p) => <Badge value={p.status} />,
                  },
                ]}
              />
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
      {create && <CreateProduct onClose={() => setCreate(false)} />}
      {selected && (
        <ProductDetail
          id={selected}
          writable={writable}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
function CreateProduct({ onClose }: { onClose: () => void }) {
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<Category[]>("/products/categories"),
  });
  const [name, setName] = useState("");
  const [categoryId, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [variants, setVariants] = useState([
    { sku: "", name: "Standard", price: "" },
  ]);
  const save = useSave(
    async () =>
      api("/products", {
        method: "POST",
        body: JSON.stringify({
          name,
          description,
          categoryId: categoryId || categories?.[0]?.id,
          status,
          variants: variants.map((v) => ({
            sku: v.sku,
            name: v.name,
            priceCents: Math.round(Number(v.price) * 100),
          })),
        }),
      }),
    "Product added",
    onClose,
  );
  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate(undefined);
  }
  return (
    <Modal title="Add a product" onClose={onClose} wide>
      <form onSubmit={submit}>
        {save.error && <ErrorBox error={save.error} />}
        <div className="form-grid">
          <Field label="Product name">
            <input
              required
              minLength={2}
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ROVE R2-4K Dual"
            />
          </Field>
          <Field label="Category">
            <select
              required
              value={categoryId || categories?.[0]?.id || ""}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Description">
          <textarea
            maxLength={5000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {["ACTIVE", "DRAFT"].map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </Field>
        <h3>Variants</h3>
        <div className="item-list">
          {variants.map((v, index) => (
            <div key={index}>
              <div className="form-grid">
                <Field label="SKU">
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={v.sku}
                    onChange={(e) =>
                      setVariants((all) =>
                        all.map((a, i) =>
                          i === index ? { ...a, sku: e.target.value } : a,
                        ),
                      )
                    }
                  />
                </Field>
                <Field label="Variant name">
                  <input
                    required
                    value={v.name}
                    onChange={(e) =>
                      setVariants((all) =>
                        all.map((a, i) =>
                          i === index ? { ...a, name: e.target.value } : a,
                        ),
                      )
                    }
                  />
                </Field>
                <Field label="Price (USD)">
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={v.price}
                    onChange={(e) =>
                      setVariants((all) =>
                        all.map((a, i) =>
                          i === index ? { ...a, price: e.target.value } : a,
                        ),
                      )
                    }
                  />
                </Field>
              </div>
              {variants.length > 1 && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() =>
                    setVariants((all) => all.filter((_, i) => i !== index))
                  }
                >
                  Remove variant
                </button>
              )}
            </div>
          ))}
        </div>
        {variants.length < 20 && (
          <button
            type="button"
            className="button secondary"
            style={{ marginTop: 12 }}
            onClick={() =>
              setVariants((all) => [...all, { sku: "", name: "", price: "" }])
            }
          >
            <Plus size={15} />
            Add variant
          </button>
        )}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <Submit pending={save.isPending}>Create product</Submit>
        </div>
      </form>
    </Modal>
  );
}
function ProductDetail({
  id,
  writable,
  onClose,
}: {
  id: string;
  writable: boolean;
  onClose: () => void;
}) {
  const { data, error, isPending } = useQuery({
    queryKey: ["products", "detail", id],
    queryFn: () => api<Product>("/products/" + id),
  });
  const [edit, setEdit] = useState(false);
  return (
    <Modal title={data?.name || "Product details"} onClose={onClose} wide>
      {isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox error={error} />
      ) : (
        data && (
          <>
            <div className="item-row">
              <Badge value={data.status} />
              <span className="muted">{data.category.name}</span>
              {writable && (
                <button
                  className="button secondary"
                  onClick={() => setEdit(!edit)}
                >
                  {edit ? "Close editor" : "Edit product"}
                </button>
              )}
            </div>
            <p className="detail-description">
              {data.description || "No description added."}
            </p>
            {edit && (
              <ProductEditor product={data} onDone={() => setEdit(false)} />
            )}
            <div className="detail-section">
              <h3>Variants & pricing</h3>
              {data.variants.map((v) => (
                <div className="variant-row" key={v.id}>
                  <div className="item-row" style={{ marginBottom: 15 }}>
                    <div className="cell-stack">
                      <strong>{v.name}</strong>
                      <small>{v.sku}</small>
                    </div>
                    {writable ? (
                      <PriceEditor id={v.id} value={v.priceCents} />
                    ) : (
                      <strong>{money(v.priceCents)}</strong>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="detail-section">
              <h3>Media</h3>
              {data.media.length ? (
                <div className="item-list">
                  {data.media.map((m) => (
                    <a
                      key={m.id}
                      className="text-link"
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {m.alt}
                    </a>
                  ))}
                </div>
              ) : (
                <p className="muted">No media added yet.</p>
              )}
              {writable && <MediaEditor id={id} />}
            </div>
          </>
        )
      )}
    </Modal>
  );
}
function ProductEditor({
  product,
  onDone,
}: {
  product: Product;
  onDone: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description);
  const [status, setStatus] = useState(product.status);
  const save = useSave(
    () =>
      api("/products/" + product.id, {
        method: "PATCH",
        body: JSON.stringify({ name, description, status }),
      }),
    "Product updated",
    onDone,
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      style={{ marginTop: 20 }}
    >
      {save.error && <ErrorBox error={save.error} />}
      <Field label="Name">
        <input
          required
          minLength={2}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Description">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Field label="Status">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {["ACTIVE", "DRAFT", "ARCHIVED"].map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
      </Field>
      <Submit pending={save.isPending} />
    </form>
  );
}
function PriceEditor({ id, value }: { id: string; value: number }) {
  const [price, setPrice] = useState(String(value / 100));
  const save = useSave(
    () =>
      api("/products/variants/" + id + "/price", {
        method: "PATCH",
        body: JSON.stringify({ priceCents: Math.round(Number(price) * 100) }),
      }),
    "Base price updated",
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      <div className="inline-form">
        <Field label="Base price (USD)">
          <input
            aria-label="Base price in dollars"
            required
            type="number"
            min=".01"
            step=".01"
            style={{ width: 120 }}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <Submit pending={save.isPending}>Update</Submit>
      </div>
      {save.error && <ErrorBox error={save.error} />}
    </form>
  );
}
function MediaEditor({ id }: { id: string }) {
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const save = useSave(
    () =>
      api("/products/" + id + "/media", {
        method: "POST",
        body: JSON.stringify({ url, alt }),
      }),
    "Media added",
    () => {
      setUrl("");
      setAlt("");
    },
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
      style={{ marginTop: 15 }}
    >
      <div className="form-grid">
        <Field label="Image URL (HTTPS)">
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </Field>
        <Field label="Image description">
          <input
            required
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
          />
        </Field>
      </div>
      {save.error && <ErrorBox error={save.error} />}
      <Submit pending={save.isPending}>Add media</Submit>
    </form>
  );
}
