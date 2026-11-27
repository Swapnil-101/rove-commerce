"use client";
import { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  Boxes,
  ChevronDown,
  CircleHelp,
  Command,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Users,
  X,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Page, Notification, Product, Order, Customer } from "@/lib/types";
import { useUser } from "./providers";
import { Loading, Modal } from "./ui";
const links = [
  ["/dashboard", "Overview", LayoutDashboard],
  ["/products", "Products", Package],
  ["/marketplaces", "Marketplaces", Store],
  ["/orders", "Orders", ShoppingBag],
  ["/inventory", "Inventory", Boxes],
  ["/customers", "Customers", Users],
  ["/support", "Customer support", Headphones],
  ["/notifications", "Notifications", Bell],
  ["/activity", "Activity timeline", Activity],
] as const;
export function Shell({ children }: { children: ReactNode }) {
  const { data: user, error, isPending } = useUser();
  const path = usePathname();
  const router = useRouter();
  const client = useQueryClient();
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const { data: notifications } = useQuery({
    queryKey: ["notifications", "badge"],
    queryFn: () =>
      api<Page<Notification> & { unread: number }>("/notifications?limit=1"),
    enabled: !!user,
  });
  useEffect(() => {
    if (error instanceof ApiError && error.status === 401)
      router.replace("/login");
  }, [error, router]);
  useEffect(() => {
    if (!user) return;
    const events = new EventSource("/api/events");
    const refresh = () => {
      void client.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "me",
      });
    };
    events.onmessage = (e) => {
      try {
        if (JSON.parse(e.data).type === "refresh") refresh();
      } catch {}
    };
    events.onerror = () => {};
    return () => events.close();
  }, [user, client]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setSearch((s) => !s);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  if (isPending) return <Loading />;
  if (!user)
    return (
      <main className="auth-error">
        <h1>We couldn’t load your session</h1>
        <p>{error?.message}</p>
        <Link href="/login" className="button">
          Return to sign in
        </Link>
      </main>
    );
  const current = links.find(([href]) => path.startsWith(href));
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobile && (
        <button
          className="sidebar-overlay"
          aria-label="Close menu"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <Link className="brand" href="/dashboard">
          ROVE<span className="brand-mark">®</span>
          <span className="brand-sub">OPERATIONS</span>
        </Link>
        <div className="workspace">
          <div className="workspace-icon">
            <Boxes size={19} />
          </div>
          <div>
            <strong>Commerce workspace</strong>
            <small>United States · USD</small>
          </div>
          <ChevronDown size={14} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {links.map(([href, text, Icon]) => (
            <Link
              key={href}
              href={href}
              className={path.startsWith(href) ? "active" : ""}
              onClick={() => setMobile(false)}
            >
              <Icon size={18} />
              <span>{text}</span>
              {href === "/notifications" && !!notifications?.unread && (
                <span className="nav-count">{notifications.unread}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="environment-card">
            <ShieldCheck size={17} />
            <div>
              Demo workspace<small>Simulated marketplace adapters</small>
            </div>
          </div>
          <Link
            className={path === "/settings" ? "active" : ""}
            href="/settings"
          >
            <Settings size={18} /> Account & sessions
          </Link>
          <a href="/api/docs" target="_blank" rel="noreferrer">
            <CircleHelp size={18} /> API documentation
          </a>
        </div>
        <div className="profile">
          <div className="avatar">
            {user.name
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.role.toLowerCase()}</small>
          </div>
          <button
            className="icon-button"
            aria-label="Sign out"
            onClick={async () => {
              await api("/auth/logout", { method: "POST", body: "{}" });
              client.clear();
              router.replace("/login");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <span className="crumb-divider">/</span>
            <strong>{current?.[1] || "Account & sessions"}</strong>
          </div>
          <div className="topbar-right">
            <button className="global-search" onClick={() => setSearch(true)}>
              <Search size={16} />
              <span>Search anything…</span>
              <kbd>⌘ K</kbd>
            </button>
            <Link
              href="/notifications"
              className="icon-button notification-bell"
              aria-label={`${notifications?.unread || 0} unread notifications`}
            >
              <Bell size={19} />
              {!!notifications?.unread && <i />}
            </Link>
            <div className="topbar-avatar">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .join("")}
            </div>
          </div>
        </header>
        <main id="main-content" className="content">
          {children}
          <footer className="page-footer">
            <span>ROVE Commerce Operations</span>
            <span>One workspace. Every channel.</span>
          </footer>
        </main>
      </div>
      {search && <SearchDialog onClose={() => setSearch(false)} />}
    </div>
  );
}
function SearchDialog({ onClose }: { onClose: () => void }) {
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(value), 250);
    return () => clearTimeout(t);
  }, [value]);
  const { data, isFetching } = useQuery({
    queryKey: ["search", term],
    queryFn: () =>
      api<{ products: Product[]; orders: Order[]; customers: Customer[] }>(
        "/search?q=" + encodeURIComponent(term),
      ),
    enabled: term.length >= 2,
  });
  const count = data
    ? data.products.length + data.orders.length + data.customers.length
    : 0;
  return (
    <Modal title="Search your workspace" onClose={onClose}>
      <label className="search-field search-large">
        <Search size={20} />
        <input
          autoFocus
          placeholder="Product, SKU, order or customer…"
          aria-label="Global search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {term.length < 2 ? (
        <p className="muted">Type at least 2 characters to search.</p>
      ) : isFetching ? (
        <Loading />
      ) : !count ? (
        <p className="muted">No matching results.</p>
      ) : (
        <div className="search-results">
          {data?.products.map((p) => (
            <Link
              key={p.id}
              href={"/products?q=" + encodeURIComponent(p.name)}
              onClick={onClose}
            >
              <Package size={18} />
              <div>
                <strong>{p.name}</strong>
                <small>Product · {p.status.toLowerCase()}</small>
              </div>
            </Link>
          ))}
          {data?.orders.map((o) => (
            <Link
              key={o.id}
              href={"/orders?q=" + encodeURIComponent(o.number)}
              onClick={onClose}
            >
              <ShoppingBag size={18} />
              <div>
                <strong>{o.number}</strong>
                <small>Order · {o.status.toLowerCase()}</small>
              </div>
            </Link>
          ))}
          {data?.customers.map((c) => (
            <Link
              key={c.id}
              href={"/customers?q=" + encodeURIComponent(c.email)}
              onClick={onClose}
            >
              <Users size={18} />
              <div>
                <strong>{c.name}</strong>
                <small>{c.email}</small>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Modal>
  );
}
