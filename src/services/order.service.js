import { parseListQuery } from "../validations/pagination.validation.js";
import { orderListSchema } from "../validations/order.validation.js";
import mongoose from "mongoose";

import orderRepository from "../repositories/order.repository.js";
import productRepository from "../repositories/product.repository.js";
import userRepository from "../repositories/user.repository.js";
import deliveryRepository from "../repositories/delivery.repository.js";

import { DELIVERY_STATUS, ORDER_STATUS, MAX_ORDER_LINES } from "../constants/index.js";
import { fromCents, MAX_CENTS, toCents } from "../utils/money.js";
import AppError from "../utils/AppError.js";

const ALLOWED_TRANSITIONS = Object.freeze({
  [ORDER_STATUS.PENDING]: [
    ORDER_STATUS.PROCESSING,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.PROCESSING]: [
    ORDER_STATUS.SHIPPED,
    ORDER_STATUS.CANCELLED,
  ],
  [ORDER_STATUS.SHIPPED]: [
    ORDER_STATUS.DELIVERED,
  ],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.CANCELLED]: [],
});

class OrderService {
  async getAllOrders(query) {
    return orderRepository.getAll(parseListQuery(orderListSchema, query));
  }

  async getOrderById(id) {
    const order = await orderRepository.getById(id);

    if (!order) {
      throw new AppError("ORDER_NOT_FOUND");
    }

    return order;
  }

  async createOrder(orderData) {
    const { user, products, priority } = orderData;

    if (!Array.isArray(products) || products.length === 0 || products.length > MAX_ORDER_LINES) {
      throw new AppError("VALIDATION_ERROR");
    }

    const productIds = new Set();

    for (const item of products) {
      if (
        !item ||
        !mongoose.isValidObjectId(item.product) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        throw new AppError("VALIDATION_ERROR");
      }

      const productId = String(item.product).toLowerCase();

      if (productIds.has(productId)) {
        throw new AppError("VALIDATION_ERROR");
      }

      productIds.add(productId);
    }

    return mongoose.connection.transaction(async (session) => {
      const existingUser = await userRepository.lockReference(user, session);

      if (!existingUser) {
        throw new AppError("USER_NOT_FOUND");
      }

      const orderProducts = [];
      let total = 0n;

      for (const item of products) {
        const product = await productRepository.reserveStock(item.product, item.quantity, { session });
        if (!product) {
          if (!(await productRepository.exists(item.product, session))) {
            throw new AppError("PRODUCT_NOT_FOUND");
          }
          throw new AppError("ORDER_INSUFFICIENT_STOCK");
        }
        const cents = toCents(product.price);
        total += cents * BigInt(item.quantity);
        if (total > MAX_CENTS) throw new AppError("MONEY_OUT_OF_RANGE");

        orderProducts.push({
          product: product._id,
          quantity: item.quantity,
          unitPrice: fromCents(cents),
        });
      }

      return orderRepository.create(
        {
          user,
          products: orderProducts,
          total: fromCents(total),
          priority,
          status: ORDER_STATUS.PENDING,
        },
        { session }
      );
    });
  }

  async updateOrder(id, orderData) {
    if (
      !orderData ||
      typeof orderData !== "object" ||
      Array.isArray(orderData)
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    const { status, priority } = orderData;

    const allowedFields = ["status", "priority"];

    const fields = Object.keys(orderData);

    if (
      fields.length === 0 ||
      fields.some((field) => !allowedFields.includes(field))
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    if (status === ORDER_STATUS.CANCELLED) {
      if (priority !== undefined) {
        throw new AppError("VALIDATION_ERROR");
      }

      return this.cancelOrder(id);
    }

    return mongoose.connection.transaction(async (session) => {
      const order = await orderRepository.getById(
        id,
        { session }
      );

      if (!order) {
        throw new AppError("ORDER_NOT_FOUND");
      }

      const changes = {};

      if (priority !== undefined) {
        changes.priority = priority;
      }

      if (status !== undefined) {
        const allowedStatuses =
          ALLOWED_TRANSITIONS[order.status] ?? [];

        if (!allowedStatuses.includes(status)) {
          throw new AppError(
            "ORDER_INVALID_STATUS_TRANSITION"
          );
        }

        // Cuando existe una entrega, su finalización
        // debe gestionarse desde DeliveryService.
        // Así ambos documentos se actualizan dentro
        // de la misma transacción.
        if (status === ORDER_STATUS.DELIVERED) {
          const delivery =
            await deliveryRepository.existsByOrderId(id, session);

          if (delivery) {
            throw new AppError(
              "ORDER_DELIVERY_CONFLICT"
            );
          }
        }

        changes.status = status;
      }

      if (Object.keys(changes).length === 0) {
        throw new AppError("VALIDATION_ERROR");
      }

      const updatedOrder =
        await orderRepository.updateIfStatus(
          id,
          order.status,
          changes,
          { session }
        );

      if (!updatedOrder) {
        throw new AppError(
          "ORDER_INVALID_STATUS_TRANSITION"
        );
      }

      return updatedOrder;
    });
  }

  async cancelOrder(id) {
    return mongoose.connection.transaction(async (session) => {
      const order = await orderRepository.getForCancellation(id, session);

      if (!order) {
        throw new AppError("ORDER_NOT_FOUND");
      }

      if (order.status === ORDER_STATUS.CANCELLED) {
        throw new AppError("ORDER_ALREADY_CANCELLED");
      }

      const delivery = await deliveryRepository.getStatusByOrderId(id, session);
      const cancelledDelivery = delivery?.status === DELIVERY_STATUS.CANCELLED;
      const eligible = [ORDER_STATUS.PENDING, ORDER_STATUS.PROCESSING].includes(order.status) ||
        (order.status === ORDER_STATUS.SHIPPED && cancelledDelivery);
      if (!eligible) throw new AppError("ORDER_CANNOT_BE_CANCELLED");

      if (delivery && !cancelledDelivery) {
        throw new AppError("ORDER_DELIVERY_CONFLICT");
      }

      const updatedOrder =
        await orderRepository.updateIfStatus(
          id,
          order.status,
          { status: ORDER_STATUS.CANCELLED },
          { session }
        );

      if (!updatedOrder) {
        throw new AppError(
          "ORDER_INVALID_STATUS_TRANSITION"
        );
      }

      for (const item of order.products) {
        const productId =
          item.product?._id ?? item.product;

        const releasedProduct =
          await productRepository.releaseStock(
            productId,
            item.quantity,
            { session }
          );

        if (!releasedProduct) {
          if (!(await productRepository.exists(productId, session))) {
            throw new AppError("PRODUCT_NOT_FOUND");
          }
          throw new AppError("STOCK_LIMIT_EXCEEDED");
        }
      }

      return updatedOrder;
    });
  }

  async deleteOrder(id) {
    return mongoose.connection.transaction(async (session) => {
      const order = await orderRepository.getById(
        id,
        { session }
      );

      if (!order) {
        throw new AppError("ORDER_NOT_FOUND");
      }

      if (order.status !== ORDER_STATUS.CANCELLED) {
        throw new AppError("ORDER_CANNOT_BE_DELETED");
      }

      const delivery = await deliveryRepository.existsByOrderId(id, session);

      if (delivery) {
        throw new AppError("ORDER_DELIVERY_CONFLICT");
      }

      return orderRepository.delete(id, { session });
    });
  }
}

const orderService = new OrderService();

export default orderService;
