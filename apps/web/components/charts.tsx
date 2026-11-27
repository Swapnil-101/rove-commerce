"use client";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
export default function RevenueChart({
  data,
}: {
  data: { day: string; revenue: number; orders: number }[];
}) {
  return (
    <div
      className="revenue-chart"
      role="img"
      aria-label="Daily revenue over the selected period"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 14, right: 10, left: 0, bottom: 0 }}
        >
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2d8c74" stopOpacity={0.18} />
              <stop offset="100%" stopColor="#2d8c74" stopOpacity={0.015} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 5"
            vertical={false}
            stroke="#edf0f3"
          />
          <XAxis
            dataKey="day"
            tickFormatter={(v) =>
              new Date(v + "T12:00:00").toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            }
            tick={{ fontSize: 12, fill: "#7c8794" }}
            axisLine={false}
            tickLine={false}
            minTickGap={42}
          />
          <YAxis
            tickFormatter={(v) =>
              "$" +
              new Intl.NumberFormat("en-US", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(Number(v))
            }
            tick={{ fontSize: 12, fill: "#7c8794" }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <Tooltip
            formatter={(value) => [
              "$" + Number(value).toLocaleString(),
              "Revenue",
            ]}
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #e4e8ec",
              fontSize: 14,
            }}
            labelFormatter={(value) =>
              new Date(String(value) + "T12:00:00").toLocaleDateString()
            }
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="#2d8c74"
            strokeWidth={2.5}
            fill="url(#revenue-fill)"
            activeDot={{ r: 5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
