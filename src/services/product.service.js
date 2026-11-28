import { parseListQuery } from "../validations/pagination.validation.js";
import { productListSchema } from "../validations/product.validation.js";
import mongoose from "mongoose";

import productRepository from "../repositories/product.repository.js";
import orderRepository from "../repositories/order.repository.js";

import { PRODUCT_STATUS, MAX_STOCK } from "../constants/index.js";
import { fromCents, toCents } from "../utils/money.js";
import AppError from "../utils/AppError.js";

const PRODUCT_FIELDS = [
  "name",
  "description",
  "category",
  "price",
];

class ProductService {
  async getAllProducts(query = {}) {
    const { page, limit, filters: { category, status } } = parseListQuery(productListSchema, query);
    const filters = {};

    if (category) {
      filters.category = category;
    }

    if (status) {
      if (!Object.values(PRODUCT_STATUS).includes(status)) {
        throw new AppError("INVALID_PRODUCT_STATUS");
      }
      filters.status = status;
    }

    return productRepository.getAll({ page, limit, filters });
  }

  async getProductById(id) {
    const product = await productRepository.getById(id);

    if (!product) {
      throw new AppError("PRODUCT_NOT_FOUND");
    }

    return product;
  }

  async createProduct(productData) {
    if (
      !productData ||
      typeof productData !== "object" ||
      Array.isArray(productData)
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    const data = { ...productData };

    if (
      !Number.isSafeInteger(data.stock) ||
      data.stock < 0
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    data.status =
      data.stock > 0
        ? PRODUCT_STATUS.AVAILABLE
        : PRODUCT_STATUS.OUT_OF_STOCK;

    data.price = fromCents(toCents(data.price));
    return productRepository.create(data);
  }

  async updateProduct(id, productData) {
    if (
      !productData ||
      typeof productData !== "object" ||
      Array.isArray(productData)
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    const fields = Object.keys(productData);

    if (
      fields.length === 0 ||
      fields.some(
        (field) => !PRODUCT_FIELDS.includes(field)
      )
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    const data = { ...productData };
    if (data.price !== undefined) data.price = fromCents(toCents(data.price));
    const updated = await productRepository.update(id, data);
    if (!updated) throw new AppError("PRODUCT_NOT_FOUND");
    return updated;
  }

  async adjustProductStock(id, adjustment) {
    if (
      !Number.isSafeInteger(adjustment) ||
      adjustment === 0
    ) {
      throw new AppError("VALIDATION_ERROR");
    }

    return mongoose.connection.transaction(
      async (session) => {
        const product =
          await productRepository.getById(
            id,
            { session }
          );

        if (!product) {
          throw new AppError("PRODUCT_NOT_FOUND");
        }

        if (!Number.isSafeInteger(product.stock) || product.stock < 0) {
          throw new AppError("STOCK_LIMIT_EXCEEDED");
        }
        const next = BigInt(product.stock) + BigInt(adjustment);
        if (next < 0n) {
          throw new AppError(
            "PRODUCT_INSUFFICIENT_STOCK"
          );
        }

        if (adjustment > 0) {
          const reserved = await orderRepository.reservedQuantity(id, session);
          if (next + reserved > BigInt(MAX_STOCK)) throw new AppError("STOCK_LIMIT_EXCEEDED");
        }
        const nextStock = Number(next);

        const updatedProduct =
          await productRepository.updateIfStockMatches(
            id,
            product.stock,
            {
              stock: nextStock,
              status:
                nextStock > 0
                  ? PRODUCT_STATUS.AVAILABLE
                  : PRODUCT_STATUS.OUT_OF_STOCK,
            },
            { session }
          );

        if (!updatedProduct) {
          throw new AppError(
            "PRODUCT_STOCK_CONFLICT"
          );
        }

        return updatedProduct;
      }
    );
  }

  async deleteProduct(id) {
    return mongoose.connection.transaction(
      async (session) => {
        const product =
          await productRepository.getById(
            id,
            { session }
          );

        if (!product) {
          throw new AppError("PRODUCT_NOT_FOUND");
        }

        const hasOrders =
          await orderRepository.existsByProductId(
            id,
            { session }
          );

        if (hasOrders) {
          throw new AppError("PRODUCT_IN_USE");
        }

        return productRepository.delete(
          id,
          { session }
        );
      }
    );
  }
}

const productService = new ProductService();

export default productService;
