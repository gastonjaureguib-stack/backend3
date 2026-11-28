import { paginate } from "./paginate.js";
import Product from "../models/product.model.js";
import { PRODUCT_STATUS, MAX_STOCK } from "../constants/index.js";

class ProductRepository {
  async getAll({ filters, page, limit }) {
    const query = Product.find(filters)
      .select("-__v");

    return paginate(query, { page, limit });
  }

  async exists(id, session) {
    return Product.exists({ _id: id }).session(session);
  }

  async getById(id, options = {}) {
    const { session = null } = options;

    return Product.findById(id)
      .select("-__v")
      .session(session)
      .lean();
  }

  async create(productData, options = {}) {
    const { session = null } = options;

    if (!session) {
      return Product.create(productData);
    }

    const [product] = await Product.create(
      [productData],
      { session }
    );

    return product;
  }

  async createMany(productsData, options = {}) {
    const { session = null } = options;

    return Product.insertMany(
      productsData,
      session ? { session } : {}
    );
  }

  async update(id, productData, options = {}) {
    const { session = null } = options;

    return Product.findByIdAndUpdate(
      id,
      { $set: productData },
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-__v");
  }

  async updateIfStockMatches(
    id,
    expectedStock,
    productData,
    options = {}
  ) {
    const { session = null } = options;

    return Product.findOneAndUpdate(
      {
        _id: id,
        stock: expectedStock,
      },
      {
        $set: productData,
      },
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-__v");
  }

  async reserveStock(id, quantity, options = {}) {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
    const { session = null } = options;

    return Product.findOneAndUpdate(
      {
        _id: id,
        stock: { $gte: quantity, $lte: MAX_STOCK },
        $expr: { $eq: ["$stock", { $trunc: "$stock" }] },
        status: PRODUCT_STATUS.AVAILABLE,
      },
      [
        {
          $set: {
            stock: {
              $subtract: ["$stock", quantity],
            },
          },
        },
        {
          $set: {
            status: {
              $cond: [
                { $gt: ["$stock", 0] },
                PRODUCT_STATUS.AVAILABLE,
                PRODUCT_STATUS.OUT_OF_STOCK,
              ],
            },
          },
        },
      ],
      {
        returnDocument: "after",
        session,
        updatePipeline: true,
      }
    ).select("price");
  }

  async releaseStock(id, quantity, options = {}) {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
    const { session = null } = options;

    return Product.findOneAndUpdate(
      {
        _id: id,
        stock: { $gte: 0, $lte: MAX_STOCK - quantity },
        $expr: { $eq: ["$stock", { $trunc: "$stock" }] },
      },
      [
        {
          $set: {
            stock: {
              $add: ["$stock", quantity],
            },
          },
        },
        {
          $set: {
            status: PRODUCT_STATUS.AVAILABLE,
          },
        },
      ],
      {
        returnDocument: "after",
        session,
        updatePipeline: true,
      }
    ).select("-__v");
  }

  async delete(id, options = {}) {
    const { session = null } = options;

    return Product.findByIdAndDelete(
      id,
      { session }
    );
  }
}

const productRepository = new ProductRepository();

export default productRepository;
