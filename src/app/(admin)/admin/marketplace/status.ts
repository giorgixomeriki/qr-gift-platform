import type { MarketplaceOrder } from "@/db/schema";

export function statusTone(status: MarketplaceOrder["status"]): "neutral" | "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "ACTIVATED":
    case "FULFILLED":
      return "success";
    case "CANCELED":
    case "REFUNDED":
      return "danger";
    case "PARTIALLY_REFUNDED":
      return "warning";
    case "RECORDED":
      return "neutral";
    default:
      return "info";
  }
}
