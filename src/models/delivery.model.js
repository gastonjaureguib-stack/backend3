import mongoose from "mongoose";
import { DELIVERY_STATUS } from "../constants/index.js";
import fileMetadataSchema from "./fileMetadata.schema.js";

const deliverySchema = new mongoose.Schema(
  {
    receipts: { type: [fileMetadataSchema], default: [] },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      unique: true,
    },

    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(DELIVERY_STATUS),
      default: DELIVERY_STATUS.PENDING,
    },

    deliveryAddress: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

deliverySchema.index({ driver: 1 });
deliverySchema.index({ createdAt: -1, _id: -1 });
deliverySchema.index({ status: 1, createdAt: -1, _id: -1 });

const Delivery = mongoose.model("Delivery", deliverySchema);

export default Delivery;
