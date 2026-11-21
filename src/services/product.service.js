import { parseListQuery } from "../validations/pagination.validation.js";
import { productListSchema } from "../validations/product.validation.js";
import mongoose from "mongoose";

import productRepository from "../repositories/product.repository.js";
import orderRepository from "../repositories/order.repository.js";

import { PRODUCT_STATUS } from "../constants/index.js";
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

    const existingProduct =
      await productRepository.getById(id);

    if (!existingProduct) {
      throw new AppError("PRODUCT_NOT_FOUND");
    }

    return productRepository.update(
      id,
      productData
    );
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

        const nextStock =
          product.stock + adjustment;

        if (!Number.isSafeInteger(nextStock)) {
          throw new AppError("VALIDATION_ERROR");
        }

        if (nextStock < 0) {
          throw new AppError(
            "PRODUCT_INSUFFICIENT_STOCK"
          );
        }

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
