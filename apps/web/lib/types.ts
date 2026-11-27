export type Role = "ADMIN" | "OPERATIONS" | "SUPPORT" | "VIEWER";
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}
export interface Category {
  id: string;
  name: string;
}
export interface Warehouse {
  id: string;
  name: string;
  location: string;
}
export interface Variant {
  id: string;
  name: string;
  sku: string;
  priceCents: number;
  costCents: number;
  productId: string;
  attributes: Record<string, string>;
  stocks?: Stock[];
  listings?: Listing[];
  product?: Product;
}
export interface Product {
  id: string;
  name: string;
  description: string;
  status: string;
  categoryId: string;
  category: Category;
  variants: Variant[];
  media: { id: string; url: string; alt: string }[];
  createdAt: string;
}
export interface Stock {
  id: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  warehouseId: string;
  variantId: string;
  warehouse: Warehouse;
  variant: Variant & { product: Product };
}
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  _count?: { orders: number; tickets: number };
}
export interface Marketplace {
  id: string;
  name: string;
  code: string;
  enabled: boolean;
  mode: string;
  syncStatus: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  accountName: string | null;
  externalSellerId: string | null;
  region: string;
  connectionStatus: "CONNECTED" | "DISCONNECTED";
  connectedAt: string;
  permissions: string[];
  pendingOrders: number;
  latestRun: MarketplaceSyncRun | null;
  _count: { listings: number; orders: number };
}
export interface Listing {
  id: string;
  priceOverrideCents: number | null;
  inventoryOverride: number | null;
  syncStatus: string;
  syncedAt: string | null;
  publishedPriceCents: number | null;
  publishedInventory: number | null;
  publishedTitle: string | null;
  publishedAt: string | null;
  variant: Variant;
  marketplace: Marketplace;
}
export interface MarketplaceSyncRun {
  id: string;
  scope: string;
  status: string;
  actorName: string;
  published: number;
  imported: number;
  skipped: number;
  failed: number;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
}
export interface MockMarketplaceOrder {
  id: string;
  externalId: string;
  customerName: string;
  customerEmail: string;
  items: {
    sku: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
  }[];
  totalCents: number;
  status: string;
  error: string | null;
  placedAt: string;
  localOrder: {
    id: string;
    number: string;
    status: string;
    totalCents: number;
  } | null;
}
export interface Order {
  id: string;
  number: string;
  status: string;
  totalCents: number;
  currency: string;
  version: number;
  createdAt: string;
  customer: Customer;
  marketplace: Marketplace;
  _count?: { items: number };
  items?: {
    id: string;
    quantity: number;
    unitPriceCents: number;
    variant: Variant;
  }[];
  history?: {
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string;
    createdAt: string;
  }[];
  reservations?: {
    id: string;
    quantity: number;
    state: string;
    stock: Stock;
  }[];
}
export interface Ticket {
  id: string;
  number: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  slaDueAt: string;
  createdAt: string;
  customer: Customer;
  attachments?: {
    id: string;
    filename: string;
    size: number;
    mimeType: string;
  }[];
  _count?: { attachments: number };
}
export interface Activity {
  id: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  metadata: Record<string, unknown>;
}
export interface Notification {
  id: string;
  title: string;
  body: string;
  href: string;
  readAt: string | null;
  createdAt: string;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}
export interface Dashboard {
  days: number;
  revenueCents: number;
  revenueChange: number | null;
  orders: number;
  orderChange: number | null;
  activeProducts: number;
  openTickets: number;
  lowStock: number;
  availableUnits: number;
  channels: { name: string; code: string; total: number; orders: number }[];
  trend: { day: string; revenue: number; orders: number }[];
  recentOrders: Order[];
}
export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
export const date = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export const time = (value: string) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const label = (value: string) =>
  value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
