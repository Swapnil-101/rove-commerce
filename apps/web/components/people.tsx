"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  Activity as ActivityIcon,
  Bell,
  Check,
  Monitor,
  Plus,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { api } from "@/lib/api";
import { useList, useSave } from "@/lib/hooks";
import {
  Activity,
  Customer,
  Notification,
  Page,
  label,
  time,
} from "@/lib/types";
import { useUser } from "./providers";
import {
  Badge,
  Empty,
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
export function Customers() {
  const list = useList<Customer>("customers");
  const { data: user } = useUser();
  const writable = ["ADMIN", "OPERATIONS", "SUPPORT"].includes(
    user?.role || "",
  );
  const [create, setCreate] = useState(false);
  return (
    <>
      <Heading
        title="Customers"
        description="The people behind your orders, all in one place."
        action={
          writable && (
            <button className="button" onClick={() => setCreate(true)}>
              <Plus size={16} />
              Add customer
            </button>
          )
        }
      />
      <section className="panel">
        <FilterBar search={list.q} onSearch={list.setQ} />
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
                    label: "Customer",
                    render: (c) => (
                      <div className="product-cell">
                        <span className="product-thumb">
                          <UserRound size={20} />
                        </span>
                        <div className="cell-stack">
                          <strong>{c.name}</strong>
                          <small>{c.email}</small>
                        </div>
                      </div>
                    ),
                  },
                  { label: "Phone", render: (c) => c.phone || "—" },
                  { label: "Orders", render: (c) => c._count?.orders || 0 },
                  {
                    label: "Support tickets",
                    render: (c) => c._count?.tickets || 0,
                  },
                  {
                    label: "Actions",
                    render: (c) => (
                      <Link
                        className="text-link"
                        href={"/orders?q=" + encodeURIComponent(c.email)}
                      >
                        View orders
                      </Link>
                    ),
                  },
                ]}
              />
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
      {create && <CreateCustomer onClose={() => setCreate(false)} />}
    </>
  );
}
function CreateCustomer({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const save = useSave(
    () =>
      api("/customers", {
        method: "POST",
        body: JSON.stringify({ name, email, phone }),
      }),
    "Customer added",
    onClose,
  );
  return (
    <Modal title="Add a customer" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(undefined);
        }}
      >
        {save.error && <ErrorBox error={save.error} />}
        <Field label="Full name">
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Email address">
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Phone (optional)">
          <input
            type="tel"
            maxLength={30}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <div className="form-actions">
          <Submit pending={save.isPending}>Add customer</Submit>
        </div>
      </form>
    </Modal>
  );
}
export function Notifications() {
  const [page, setPage] = useState(1);
  const { data, error, isPending } = useQuery({
    queryKey: ["notifications", page],
    queryFn: () =>
      api<Page<Notification> & { unread: number }>(
        "/notifications?page=" + page,
      ),
  });
  const read = useSave(
    (id: string) =>
      api("/notifications/" + id + "/read", { method: "PATCH", body: "{}" }),
    "Marked as read",
  );
  return (
    <>
      <Heading
        title="Notification center"
        description={
          data
            ? `${data.unread} unread notifications. Stay close to what needs your attention.`
            : "Stay close to what needs your attention."
        }
      />
      <section className="panel">
        {read.error && <ErrorBox error={read.error} />}
        {isPending ? (
          <Loading />
        ) : error ? (
          <ErrorBox error={error} />
        ) : (
          data && (
            <>
              {!data.items.length ? (
                <Empty
                  title="You’re all caught up"
                  description="Your notifications will appear here."
                />
              ) : (
                <div className="notification-list">
                  {data.items.map((n) => (
                    <article
                      className={`notification-item ${n.readAt ? "" : "unread"}`}
                      key={n.id}
                    >
                      <span className="notice-icon">
                        <Bell size={18} />
                      </span>
                      <div>
                        <strong>{n.title}</strong>
                        <p>{n.body}</p>
                        <small>{time(n.createdAt)}</small>
                        <Link className="text-link" href={n.href}>
                          Open related page
                        </Link>
                      </div>
                      {!n.readAt && (
                        <button
                          className="icon-button"
                          aria-label={"Mark as read: " + n.title}
                          disabled={read.isPending}
                          onClick={() => read.mutate(n.id)}
                        >
                          <Check size={18} />
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
              <Pagination data={data} onPage={setPage} />
            </>
          )
        )}
      </section>
    </>
  );
}
export function Timeline() {
  const list = useList<Activity>("activity");
  return (
    <>
      <Heading
        title="Activity timeline"
        description="A shared record of changes, decisions and work getting done."
      />
      <section className="panel">
        <FilterBar search={list.q} onSearch={list.setQ} />
        {list.isPending ? (
          <Loading />
        ) : list.error ? (
          <ErrorBox error={list.error} />
        ) : (
          list.data && (
            <>
              {!list.data.items.length ? (
                <Empty />
              ) : (
                <div className="timeline-list">
                  {list.data.items.map((a) => (
                    <article className="timeline-item" key={a.id}>
                      <span className="timeline-avatar">
                        <ActivityIcon size={17} />
                      </span>
                      <div>
                        <strong>{a.actorName}</strong>
                        <p>{a.action}</p>
                        <Badge value={a.entityType} />
                      </div>
                      <time>{time(a.createdAt)}</time>
                    </article>
                  ))}
                </div>
              )}
              <Pagination data={list.data} onPage={list.setPage} />
            </>
          )
        )}
      </section>
    </>
  );
}
interface Session {
  id: string;
  userAgent: string;
  ip: string;
  createdAt: string;
  expiresAt: string;
}
export function Settings() {
  const { data: user } = useUser();
  const {
    data: sessions,
    error,
    isPending,
  } = useQuery({
    queryKey: ["sessions"],
    queryFn: () => api<Session[]>("/auth/sessions"),
  });
  const revoke = useSave(
    (id: string) =>
      api("/auth/sessions/" + id, { method: "DELETE", body: "{}" }),
    "Session revoked",
  );
  return (
    <>
      <Heading
        title="Account & sessions"
        description="Your access, your devices and the security of your workspace."
      />
      <div className="settings-grid">
        <section className="panel settings-card">
          <h2>Your account</h2>
          <div className="avatar">
            {user?.name
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </div>
          <h3>{user?.name}</h3>
          <p className="muted" style={{ marginTop: 7 }}>
            {user?.email}
          </p>
          <div className="detail-section">
            <Badge value={user?.role || "VIEWER"} />
            <p className="muted" style={{ marginTop: 12 }}>
              Permissions are enforced at the API layer for every action.
            </p>
          </div>
          <div className="detail-section">
            <ShieldCheck size={22} className="positive" />
            <p className="muted" style={{ marginTop: 9 }}>
              Secure HttpOnly cookies, rotating refresh tokens and revocable
              sessions.
            </p>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Active sessions</h2>
              <p>
                Revoke any device you no longer use. Revoking this browser signs
                you out.
              </p>
            </div>
            <Monitor size={21} />
          </div>
          {revoke.error && <ErrorBox error={revoke.error} />}
          {isPending ? (
            <Loading />
          ) : error ? (
            <ErrorBox error={error} />
          ) : (
            <div className="notification-list">
              {sessions?.map((s) => (
                <article className="notification-item" key={s.id}>
                  <span className="notice-icon">
                    <Monitor size={19} />
                  </span>
                  <div>
                    <strong>
                      {s.userAgent.includes("Chrome")
                        ? "Chrome"
                        : s.userAgent.includes("Safari")
                          ? "Safari"
                          : "Browser session"}
                    </strong>
                    <p>{s.ip}</p>
                    <small>
                      Signed in {time(s.createdAt)} · Expires{" "}
                      {time(s.expiresAt)}
                    </small>
                  </div>
                  <button
                    className="button secondary"
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(s.id)}
                  >
                    Revoke
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
