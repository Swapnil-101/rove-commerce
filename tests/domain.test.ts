import { describe, it, expect } from "vitest";
import { canTransition, slaHours, available } from "../apps/api/src/domain";
describe("Order lifecycle", () => {
  it("allows the fulfillment path", () => {
    for (const [from, to] of [
      ["PENDING", "CONFIRMED"],
      ["CONFIRMED", "PACKED"],
      ["PACKED", "SHIPPED"],
      ["SHIPPED", "DELIVERED"],
    ] as const)
      expect(canTransition(from, to)).toBe(true);
  });
  it("prevents skipping fulfillment or reopening a terminal order", () => {
    expect(canTransition("PENDING", "SHIPPED")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
  });
  it("allows cancellation before shipping", () => {
    expect(canTransition("PENDING", "CANCELLED")).toBe(true);
    expect(canTransition("PACKED", "CANCELLED")).toBe(true);
  });
});
describe("Support SLA policy", () => {
  it("gives urgent customers a shorter response deadline", () => {
    expect(slaHours("URGENT")).toBe(2);
    expect(slaHours("HIGH")).toBe(8);
    expect(slaHours("NORMAL")).toBe(24);
    expect(slaHours("LOW")).toBe(72);
  });
});
describe("Inventory availability", () => {
  it("excludes reserved stock from the sellable balance", () => {
    expect(available(8, 5)).toBe(3);
    expect(available(5, 5)).toBe(0);
  });
});
