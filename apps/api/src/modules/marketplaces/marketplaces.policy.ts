import { ForbiddenException, ConflictException } from "@nestjs/common";
import { Marketplace, MarketplacePermission } from "@prisma/client";
export type SyncScope = "ALL" | "CATALOG" | "ORDERS";
export const catalogPermissions: MarketplacePermission[] = [
  "CATALOG_WRITE",
  "PRICING_WRITE",
  "INVENTORY_WRITE",
];
export const orderPermissions: MarketplacePermission[] = [
  "ORDERS_READ",
  "ORDERS_WRITE",
  "CUSTOMERS_READ",
];
export function requirePermissions(
  channel: Pick<Marketplace, "permissions">,
  permissions: MarketplacePermission[],
) {
  const missing = permissions.filter((p) => !channel.permissions.includes(p));
  if (missing.length)
    throw new ForbiddenException(
      "Store permission required: " + missing.join(", "),
    );
}
export function requireConnection(
  channel: Pick<Marketplace, "mode" | "enabled" | "connectionStatus">,
) {
  if (channel.mode !== "MOCK")
    throw new ConflictException("This connector supports mock accounts only");
  if (!channel.enabled || channel.connectionStatus !== "CONNECTED")
    throw new ConflictException("Connect the mock store before continuing");
}
export function requiredForScope(scope: SyncScope) {
  return [
    ...(scope !== "ORDERS" ? catalogPermissions : []),
    ...(scope !== "CATALOG" ? orderPermissions : []),
  ];
}
