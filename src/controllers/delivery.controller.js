
import deliveryService from "../services/delivery.service.js";
import { RESPONSE_STATUS } from "../constants/index.js";

class DeliveryController {
  async prepareReceipt(req, res, next) {
    await deliveryService.getReceiptTarget(req.params.id);
    next();
  }

  async addReceipt(req, res) {
    const metadata = await deliveryService.addReceipt(req.params.id, req.file);
    res.status(201).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Comprobante cargado correctamente",
      payload: metadata,
    });
  }

  async getAll(req, res) {
    const { payload, pagination } = await deliveryService.getAllDeliveries(req.query);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      payload,
      pagination,
    });
  }

  async getById(req, res) {
    const { id } = req.params;

    const delivery =
      await deliveryService.getDeliveryById(id);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      payload: delivery,
    });
  }

  async getByOrderId(req, res) {
    const { orderId } = req.params;

    const delivery =
      await deliveryService.getDeliveryByOrderId(
        orderId
      );

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      payload: delivery,
    });
  }

  async create(req, res) {
    const delivery =
      await deliveryService.createDelivery(req.body);

    return res.status(201).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Entrega creada correctamente",
      payload: delivery,
    });
  }

  async update(req, res) {
    const { id } = req.params;

    const delivery =
      await deliveryService.updateDelivery(
        id,
        req.body
      );

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Entrega actualizada correctamente",
      payload: delivery,
    });
  }

  async cancel(req, res) {
    const { id } = req.params;

    const delivery =
      await deliveryService.cancelDelivery(id);

    return res.status(200).json({
      status: RESPONSE_STATUS.SUCCESS,
      message: "Entrega cancelada correctamente",
      payload: delivery,
    });
  }

  async delete(req) {
    await deliveryService.deleteDelivery(req.params.id);
  }
}

const deliveryController = new DeliveryController();

export default deliveryController;
