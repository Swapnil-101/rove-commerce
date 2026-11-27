import { OrderStatus } from "@prisma/client";
export const transitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
export function canTransition(from: OrderStatus, to: OrderStatus) {
  return transitions[from].includes(to);
}
export function slaHours(priority: string) {
  return (
    ({ URGENT: 2, HIGH: 8, NORMAL: 24, LOW: 72 } as Record<string, number>)[
      priority
    ] || 24
  );
}
export function available(onHand: number, reserved: number) {
  return onHand - reserved;
}
