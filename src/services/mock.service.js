
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { DELIVERY_STATUS, MAX_MOCK_QUANTITY, ORDER_STATUS, PRODUCT_STATUS } from "../constants/index.js";

import {
  generateMockUsers,
  generateMockDrivers,
} from "../mocks/user.mock.js";

import { generateMockProducts } from "../mocks/product.mock.js";

import {
  generateMockOrders,
  generateStandaloneMockOrders,
} from "../mocks/order.mock.js";

import {
  generateMockDeliveries,
  generateStandaloneMockDeliveries,
} from "../mocks/delivery.mock.js";

import userRepository from "../repositories/user.repository.js";
import productRepository from "../repositories/product.repository.js";
import orderRepository from "../repositories/order.repository.js";
import deliveryRepository from "../repositories/delivery.repository.js";

import AppError from "../utils/AppError.js";
import logger from "../config/logger.config.js";

const parseQuantity = (quantity, defaultValue = 10) => {
  if (quantity === undefined) {
    return defaultValue;
  }

  if (
    typeof quantity === "boolean" ||
    quantity === null ||
    (typeof quantity === "string" && quantity.trim() === "")
  ) {
    logger.warning("Cantidad inválida solicitada para mocks");

    throw new AppError("INVALID_MOCK_QUANTITY");
  }

  const valid = typeof quantity === "string" && /^\d+$/.test(quantity);
  const parsedQuantity = valid ? Number(quantity) : NaN;

  if (
    !Number.isSafeInteger(parsedQuantity) ||
    parsedQuantity <= 0 || parsedQuantity > MAX_MOCK_QUANTITY
  ) {
    logger.warning("Cantidad inválida solicitada para mocks");

    throw new AppError("INVALID_MOCK_QUANTITY");
  }

  return parsedQuantity;
};

const hashPasswords = async (users) => {
  const hashed = [];
  for (let offset = 0; offset < users.length; offset += 4) {
    const batch = users.slice(offset, offset + 4);
    hashed.push(...await Promise.all(batch.map(async (user) => ({
      ...user,
      password: await bcrypt.hash(user.password, 10),
    }))));
  }
  return hashed;
};

const publicUsers = (users) => users.map(({ password, ...user }) => user);

export const getMockUsers = (quantity) => {
  const qty = parseQuantity(quantity);

  logger.debug(`Generando ${qty} usuarios simulados`);

  const users = generateMockUsers(qty);

  logger.info(`${users.length} usuarios simulados generados`);

  return publicUsers(users);
};

export const getMockDrivers = (quantity) => {
  const qty = parseQuantity(quantity);

  logger.debug(`Generando ${qty} repartidores simulados`);

  const drivers = generateMockDrivers(qty);

  logger.info(`${drivers.length} repartidores simulados generados`);

  return publicUsers(drivers);
};

export const getMockProducts = (quantity) => {
  const qty = parseQuantity(quantity);

  logger.debug(`Generando ${qty} productos simulados`);

  const products = generateMockProducts(qty);

  logger.info(`${products.length} productos simulados generados`);

  return products;
};

export const getMockOrders = (quantity) => {
  const qty = parseQuantity(quantity);

  logger.debug(`Iniciando generación de ${qty} pedidos simulados`);

  const users = generateMockUsers(qty);
  const products = generateMockProducts(qty);

  const orders = generateStandaloneMockOrders(
    qty,
    users,
    products
  );

  logger.info(`${orders.length} pedidos simulados generados`);

  return orders;
};

export const getMockDeliveries = (quantity) => {
  const qty = parseQuantity(quantity);

  logger.debug(`Iniciando generación de ${qty} entregas simuladas`);

  const users = generateMockUsers(qty);
  const products = generateMockProducts(qty);

  const orders = generateStandaloneMockOrders(
    qty,
    users,
    products
  );

  const drivers = generateMockDrivers(qty);

  const deliveries = generateStandaloneMockDeliveries(
    qty,
    orders,
    drivers
  );

  logger.info(`${deliveries.length} entregas simuladas generadas`);

  return deliveries;
};

export const seedMockData = async (quantity) => {
  const qty = parseQuantity(quantity);
  const users = await hashPasswords(generateMockUsers(qty));
  const drivers = await hashPasswords(generateMockDrivers(qty));

  try {
    const result = await mongoose.connection.transaction(async (session) => {
      const options = { session };
      const createdUsers = await userRepository.createMany(users, options);
      const createdDrivers = await userRepository.createMany(drivers, options);
      const products = generateMockProducts(qty).map((product) => ({
        ...product,
        stock: Math.max(1, product.stock),
        status: PRODUCT_STATUS.AVAILABLE,
      }));
      const createdProducts = await productRepository.createMany(products, options);
      const orders = [];
      for (const [index, product] of createdProducts.entries()) {
        const reserved = await productRepository.reserveStock(product._id, 1, options);
        if (!reserved) throw new AppError("MOCK_SEED_FAILED");
        orders.push({
          ...generateMockOrders(1, [createdUsers[index]], [product])[0],
          products: [{ product: product._id, quantity: 1, unitPrice: product.price }],
          total: product.price,
          status: ORDER_STATUS.PROCESSING,
        });
      }
      const createdOrders = await orderRepository.createMany(orders, options);
      const deliveries = generateMockDeliveries(qty, createdOrders, createdDrivers)
        .map((delivery) => ({ ...delivery, status: DELIVERY_STATUS.PENDING }));
      const createdDeliveries = await deliveryRepository.createMany(deliveries, options);

      return {
        users: createdUsers.length,
        drivers: createdDrivers.length,
        products: createdProducts.length,
        orders: createdOrders.length,
        deliveries: createdDeliveries.length,
      };
    });
    logger.info("Seed de ShipNow completado", result);
    return result;
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.error("Falló el seed de ShipNow", { errorName: error.name });
    throw new AppError("MOCK_SEED_FAILED");
  }
};
