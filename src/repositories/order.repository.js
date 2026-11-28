import mongoose from "mongoose";
import { ORDER_STATUS } from "../constants/index.js";
import { paginate } from "./paginate.js";
import Order from "../models/order.model.js";

class OrderRepository {
  async getAll({ filters, page, limit }) {
    const query = Order.find(filters)
      .populate("user", "firstName lastName email role")
      .populate("products.product", "name category price")
      .select("-__v");

    return paginate(query, { page, limit });
  }

  async getById(id, options = {}) {
    const { session = null } = options;

    return Order.findById(id)
      .populate("user", "firstName lastName email role")
      .populate("products.product", "name category price")
      .select("-__v")
      .session(session)
      .lean();
  }

  async getForCancellation(id, session) {
    return Order.findById(id).select("status products").session(session).lean();
  }

  async reservedQuantity(id, session) {
    const product = new mongoose.Types.ObjectId(id);
    const [result] = await Order.aggregate([
      { $match: { "products.product": product, status: {
        $in: [ORDER_STATUS.PENDING, ORDER_STATUS.PROCESSING, ORDER_STATUS.SHIPPED],
      } } },
      { $unwind: "$products" },
      { $match: { "products.product": product } },
      { $group: { _id: null, total: {
        $sum: { $toDecimal: { $toLong: "$products.quantity" } },
      } } },
    ]).session(session);
    return result ? BigInt(result.total.toString()) : 0n;
  }

  async existsByUserId(user, session) {
    return Order.exists({ user }).session(session);
  }

  async existsByProductId(productId, options = {}) {
    const { session = null } = options;

    return Order.exists({
      "products.product": productId,
    }).session(session);
  }

  async create(orderData, options = {}) {
    const { session = null } = options;

    if (!session) {
      return Order.create(orderData);
    }

    const [order] = await Order.create(
      [orderData],
      { session }
    );

    return order;
  }

  async createMany(ordersData, options = {}) {
    const { session = null } = options;

    return Order.insertMany(
      ordersData,
      session ? { session } : {}
    );
  }

  async update(id, orderData, options = {}) {
    const { session = null } = options;

    return Order.findByIdAndUpdate(
      id,
      orderData,
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-__v");
  }

  async updateIfStatus(
    id,
    expectedStatus,
    orderData,
    options = {}
  ) {
    const { session = null } = options;

    return Order.findOneAndUpdate(
      {
        _id: id,
        status: expectedStatus,
      },
      {
        $set: orderData,
      },
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-__v");
  }

  // Genera una escritura real sobre el pedido sin
  // modificar su estado ni sus datos comerciales.
  // Permite detectar conflictos entre transacciones
  // que operan sobre el mismo pedido.
  async touchIfStatus(
    id,
    expectedStatus,
    options = {}
  ) {
    const { session = null } = options;

    return Order.findOneAndUpdate(
      {
        _id: id,
        status: expectedStatus,
      },
      {
        $inc: { __v: 1 },
      },
      {
        returnDocument: "after",
        session,
      }
    ).select("-__v");
  }

  async delete(id, options = {}) {
    const { session = null } = options;

    return Order.findByIdAndDelete(
      id,
      { session }
    );
  }
}

const orderRepository = new OrderRepository();

export default orderRepository;
