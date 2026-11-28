import {
  getMockUsers,
  getMockDrivers,
  getMockProducts,
  getMockOrders,
  getMockDeliveries,
  seedMockData,
} from "../services/mock.service.js";

import { RESPONSE_STATUS } from "../constants/index.js";

export const getUsersMock = (req, res, next) => {
  const users = getMockUsers(req.query.qty);

  res.status(200).json({
    status: RESPONSE_STATUS.SUCCESS,
    quantity: users.length,
    payload: users,
  });
};

export const getDriversMock = (req, res, next) => {
  const drivers = getMockDrivers(req.query.qty);

  res.status(200).json({
    status: RESPONSE_STATUS.SUCCESS,
    quantity: drivers.length,
    payload: drivers,
  });
};

export const getProductsMock = (req, res, next) => {
  const products = getMockProducts(req.query.qty);

  res.status(200).json({
    status: RESPONSE_STATUS.SUCCESS,
    quantity: products.length,
    payload: products,
  });
};

export const getOrdersMock = (req, res, next) => {
  const orders = getMockOrders(req.query.qty);

  res.status(200).json({
    status: RESPONSE_STATUS.SUCCESS,
    quantity: orders.length,
    payload: orders,
  });
};

export const getDeliveriesMock = (req, res, next) => {
  const deliveries = getMockDeliveries(req.query.qty);

  res.status(200).json({
    status: RESPONSE_STATUS.SUCCESS,
    quantity: deliveries.length,
    payload: deliveries,
  });
};

export const seedMocks = async (req, res, next) => {
  const result = await seedMockData(req.query.qty);

  res.status(201).json({
    status: RESPONSE_STATUS.SUCCESS,
    message: "Datos de prueba insertados correctamente",
    payload: result,
  });
};