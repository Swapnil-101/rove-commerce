"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  CalendarDays,
  DollarSign,
  Download,
  Headphones,
  Package,
  ShoppingBag,
  TriangleAlert,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import { Dashboard as Summary, money, date, Activity, Page } from "@/lib/types";
import { Badge, ErrorBox, Heading, Loading, Stat, Table } from "./ui";
const Chart = dynamic(() => import("./charts"), {
  ssr: false,
  loading: () => <div className="chart-placeholder" />,
});
const colors: Record<string, string> = {
  AMAZON: "#f5a342",
  WALMART: "#3189ce",
  SHOPIFY: "#70a55d",
  EBAY: "#de6868",
  BESTBUY: "#8f83c8",
};
export function Dashboard({ initial }: { initial?: Summary }) {
  const [days, setDays] = useState("30");
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["dashboard", days],
    queryFn: () => api<Summary>("/dashboard?days=" + days),
    initialData: days === "30" ? initial : undefined,
  });
  const { data: activity } = useQuery({
    queryKey: ["activity", "recent"],
    queryFn: () => api<Page<Activity>>("/activity?limit=5"),
  });
  if (isPending) return <Loading />;
  if (error || !data)
    return <ErrorBox error={error} retry={() => void refetch()} />;
  const total = data.channels.reduce((n, c) => n + c.total, 0);
  function exportReport() {
    if (!data) return;
    const csv =
      "Metric,Value\nRevenue (USD)," +
      data.revenueCents / 100 +
      "\nOrders," +
      data.orders +
      "\nActive products," +
      data.activeProducts +
      "\nAvailable inventory," +
      data.availableUnits;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "rove-operations-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <Heading
        eyebrow="YOUR BUSINESS, AT A GLANCE"
        title="Commerce overview"
        description="A clear picture of what’s moving across your channels."
        action={
          <>
            <label className="period-select">
              <CalendarDays size={16} />
              <select
                aria-label="Dashboard date range"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              >
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </select>
            </label>
            <button className="button secondary" onClick={exportReport}>
              <Download size={16} /> Export report
            </button>
          </>
        }
      />
      <div className="live-note">
        <span className="live-dot" /> Live workspace updates <span>·</span>{" "}
        Revenue includes confirmed, packed, shipped and delivered orders
      </div>
      <div className="stats-grid">
        <Stat
          label="Total revenue"
          value={money(data.revenueCents)}
          icon={<DollarSign size={19} />}
          detail={
            data.revenueChange === null ? (
              "No previous-period revenue"
            ) : (
              <>
                <span
                  className={data.revenueChange >= 0 ? "positive" : "negative"}
                >
                  {data.revenueChange >= 0 ? "+" : ""}
                  {data.revenueChange}%
                </span>{" "}
                vs previous {days} days
              </>
            )
          }
        />
        <Stat
          label="Orders processed"
          value={data.orders.toLocaleString()}
          icon={<ShoppingBag size={19} />}
          detail={
            data.orderChange === null ? (
              "No previous-period orders"
            ) : (
              <>
                <span
                  className={data.orderChange >= 0 ? "positive" : "negative"}
                >
                  {data.orderChange >= 0 ? "+" : ""}
                  {data.orderChange}%
                </span>{" "}
                vs previous {days} days
              </>
            )
          }
        />
        <Stat
          label="Active products"
          value={data.activeProducts}
          icon={<Package size={19} />}
          detail="Across your product catalog"
        />
        <Stat
          label="Available inventory"
          value={data.availableUnits.toLocaleString()}
          icon={<Boxes size={19} />}
          detail={
            <Link href="/inventory" className="warning-text">
              {data.lowStock} balances running low
            </Link>
          }
        />
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Revenue performance</h2>
              <p>Your sales across all marketplaces</p>
            </div>
            <span className="chart-key">
              <i />
              Revenue
            </span>
          </div>
          <Chart data={data.trend} />
        </section>
        <section className="panel channels-panel">
          <div className="panel-heading">
            <div>
              <h2>Sales by channel</h2>
              <p>Where your revenue comes from</p>
            </div>
            <StoreIcon />
          </div>
          <div className="channel-total">
            {money(total)}
            <span>across {data.channels.length} channels</span>
          </div>
          <div className="stacked-bar">
            {data.channels.map((c) => (
              <span
                key={c.code}
                style={{
                  width: (total ? (c.total / total) * 100 : 20) + "%",
                  background: colors[c.code],
                }}
              />
            ))}
          </div>
          <div className="channel-list">
            {data.channels.map((c) => (
              <div className="channel-row" key={c.code}>
                <span className="channel-name">
                  <i style={{ background: colors[c.code] }} />
                  {c.name}
                </span>
                <strong>{money(c.total)}</strong>
                <small>
                  {total ? Math.round((c.total / total) * 100) : 0}%
                </small>
              </div>
            ))}
          </div>
          <Link className="panel-bottom-link" href="/marketplaces">
            Manage marketplace connections
          </Link>
        </section>
      </div>
      <div className="operations-alert">
        <div className="alert-icon">
          <TriangleAlert size={20} />
        </div>
        <div>
          <strong>A little attention goes a long way</strong>
          <p>
            {data.lowStock} inventory balances are running low and{" "}
            {data.openTickets} support tickets are open.
          </p>
        </div>
        <Link href="/inventory" className="button secondary">
          Review inventory
        </Link>
      </div>
      <div className="bottom-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Recent orders</h2>
              <p>The latest activity from your stores</p>
            </div>
            <Link href="/orders" className="text-link">
              View all orders
            </Link>
          </div>
          <Table
            items={data.recentOrders}
            columns={[
              {
                label: "Order",
                render: (o) => (
                  <Link className="text-link" href={"/orders?q=" + o.number}>
                    {o.number}
                  </Link>
                ),
              },
              {
                label: "Customer",
                render: (o) => (
                  <div className="cell-stack">
                    <strong>{o.customer.name}</strong>
                    <small>{date(o.createdAt)}</small>
                  </div>
                ),
              },
              { label: "Channel", render: (o) => o.marketplace.name },
              { label: "Status", render: (o) => <Badge value={o.status} /> },
              {
                label: "Total",
                className: "align-right",
                render: (o) => money(o.totalCents),
              },
            ]}
          />
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Latest activity</h2>
              <p>Your team, in motion</p>
            </div>
            <Link href="/activity" className="text-link">
              View all
            </Link>
          </div>
          <div className="mini-timeline">
            {activity?.items.map((a) => (
              <div key={a.id}>
                <span className="timeline-dot" />
                <div>
                  <strong>{a.actorName}</strong>
                  <p>{a.action}</p>
                  <small>
                    {new Date(a.createdAt).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
function StoreIcon() {
  return (
    <span className="panel-icon">
      <TrendingUp size={19} />
    </span>
  );
}
