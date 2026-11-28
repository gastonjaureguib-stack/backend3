import mongoose from "mongoose";
import { PRODUCT_STATUS, MAX_STOCK, MAX_MONEY } from "../constants/index.js";

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_MONEY,
    },

    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      max: MAX_STOCK,
      validate: Number.isSafeInteger,
    },

    status: {
      type: String,
      enum: Object.values(PRODUCT_STATUS),
      default: PRODUCT_STATUS.AVAILABLE,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ createdAt: -1, _id: -1 });
productSchema.index({ status: 1, createdAt: -1, _id: -1 });
productSchema.index({ category: 1, createdAt: -1, _id: -1 });

const Product = mongoose.model("Product", productSchema);

export default Product;