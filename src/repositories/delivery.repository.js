import { paginate } from "./paginate.js";
import Delivery from "../models/delivery.model.js";
import { DELIVERY_STATUS, MAX_ENTITY_FILES } from "../constants/index.js";

class DeliveryRepository {
  async addReceipt(id, metadata) {
    return Delivery.findOneAndUpdate(
      { _id: id, status: DELIVERY_STATUS.DELIVERED, ["receipts." + (MAX_ENTITY_FILES - 1)]: { $exists: false } },
      { $push: { receipts: metadata } },
      { returnDocument: "after", runValidators: true }
    ).select("_id");
  }

  async hasReceipt(id, fileId) {
    return Delivery.exists({ _id: id, "receipts._id": fileId });
  }

  async existsByDriverId(driver, session) {
    return Delivery.exists({ driver }).session(session);
  }

  async getReceiptTarget(id) {
    return Delivery.findById(id).select({ status: 1, receipts: { $slice: MAX_ENTITY_FILES } }).lean();
  }

  async getAll({ filters, page, limit }) {
    const query = Delivery.find(filters)
      .populate("order", "status priority total")
      .populate("driver", "firstName lastName email role")
      .select("-__v -receipts");

    return paginate(query, { page, limit });
  }

  async getById(id, options = {}) {
    const { session = null } = options;

    return Delivery.findById(id)
      .populate("order")
      .populate("driver", "firstName lastName email role")
      .select("-__v")
      .session(session)
      .lean();
  }

  async getStatusByOrderId(order, session) {
    return Delivery.findOne({ order }).select("status").session(session).lean();
  }

  async existsByOrderId(order, session) {
    return Delivery.exists({ order }).session(session);
  }

  async getByOrderId(orderId, options = {}) {
    const { session = null } = options;

    return Delivery.findOne({ order: orderId })
      .populate("order", "status priority total")
      .populate("driver", "firstName lastName email role")
      .select("-__v -receipts")
      .session(session)
      .lean();
  }

  async create(deliveryData, options = {}) {
    const { session = null } = options;

    if (!session) {
      return Delivery.create(deliveryData);
    }

    const [delivery] = await Delivery.create(
      [deliveryData],
      { session }
    );

    return delivery;
  }

  async createMany(deliveriesData, options = {}) {
    const { session = null } = options;

    return Delivery.insertMany(
      deliveriesData,
      session ? { session } : {}
    );
  }

  async updateIfStatus(
    id,
    expectedStatus,
    deliveryData,
    options = {}
  ) {
    const { session = null } = options;

    return Delivery.findOneAndUpdate(
      {
        _id: id,
        status: expectedStatus,
      },
      {
        $set: deliveryData,
      },
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-__v");
  }

}

const deliveryRepository = new DeliveryRepository();

export default deliveryRepository;
