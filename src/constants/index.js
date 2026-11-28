export const DOCUMENT_TYPES = Object.freeze([
  "identification", "proof_of_address", "other",
]);

export const USER_ROLES = Object.freeze({
  ADMIN: "admin",
  USER: "user",
  DRIVER: "driver",
});

export const PRODUCT_STATUS = Object.freeze({
  AVAILABLE: "available",
  OUT_OF_STOCK: "out_of_stock",
});

export const ORDER_STATUS = Object.freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  SHIPPED: "shipped",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
});

export const ORDER_PRIORITY = Object.freeze({
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
});

export const DELIVERY_STATUS = Object.freeze({
  PENDING: "pending",
  ASSIGNED: "assigned",
  IN_TRANSIT: "in_transit",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
});

export const RESPONSE_STATUS = Object.freeze({
  SUCCESS: "success",
  ERROR: "error",
});

export const MAX_ENTITY_FILES = 10;
export const MAX_MOCK_QUANTITY = 50;
export const MAX_ORDER_LINES = 50;
export const MAX_STOCK = Number.MAX_SAFE_INTEGER;
export const MAX_MONEY = 1_000_000_000_000;
