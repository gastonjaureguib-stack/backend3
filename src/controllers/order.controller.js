
import orderService from "../services/order.service.js";
import { RESPONSE_STATUS } from "../constants/index.js";

class OrderController {
  async getAll(req, res) {
    const { payload, pagination } = await orderService.getAllOrders(req.query);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      payload,
      pagination,
    });
  }

  async getById(req, res) {
    const { id } = req.params;

    const order = await orderService.getOrderById(id);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      payload: order,
    });
  }

  async create(req, res) {
    const order = await orderService.createOrder(
      req.body
    );

    return res.status(201).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Pedido creado correctamente",
      payload: order,
    });
  }

  async update(req, res) {
    const { id } = req.params;

    const order = await orderService.updateOrder(
      id,
      req.body
    );

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Pedido actualizado correctamente",
      payload: order,
    });
  }

  async delete(req, res) {
    const { id } = req.params;

    await orderService.deleteOrder(id);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Pedido eliminado correctamente",
    });
  }
}

const orderController = new OrderController();

export default orderController;
