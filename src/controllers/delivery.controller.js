
import deliveryService from "../services/delivery.service.js";
import { RESPONSE_STATUS } from "../constants/index.js";

class DeliveryController {
  async prepareReceipt(req, res, next) {
    try {
      await deliveryService.getReceiptTarget(req.params.id);
      next();
    } catch (error) {
      next(error);
    }
  }

  async addReceipt(req, res, next) {
    try {
      const metadata = await deliveryService.addReceipt(req.params.id, req.file);
      res.status(201).json({
        status: RESPONSE_STATUS.SUCCESS,
        message: "Comprobante cargado correctamente",
        payload: metadata,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAll(req, res, next) {
    try {
      const { payload, pagination } = await deliveryService.getAllDeliveries(req.query);

      return res.status(200).json({
        status: RESPONSE_STATUS.SUCCESS,
        payload,
        pagination,
      });
    } catch (error) {
      return next(error);
    }
  }

  async getById(req, res, next) {
    try {
      const { id } = req.params;

      const delivery =
        await deliveryService.getDeliveryById(id);

      return res.status(200).json({
        status: RESPONSE_STATUS.SUCCESS,
        payload: delivery,
      });
    } catch (error) {
      return next(error);
    }
  }

  async getByOrderId(req, res, next) {
    try {
      const { orderId } = req.params;

      const delivery =
        await deliveryService.getDeliveryByOrderId(
          orderId
        );

      return res.status(200).json({
        status: RESPONSE_STATUS.SUCCESS,
        payload: delivery,
      });
    } catch (error) {
      return next(error);
    }
  }

  async create(req, res, next) {
    try {
      const delivery =
        await deliveryService.createDelivery(req.body);

      return res.status(201).json({
        status: RESPONSE_STATUS.SUCCESS,
        message: "Entrega creada correctamente",
        payload: delivery,
      });
    } catch (error) {
      return next(error);
    }
  }

  async update(req, res, next) {
    try {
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
    } catch (error) {
      return next(error);
    }
  }

  async cancel(req, res, next) {
    try {
      const { id } = req.params;

      const delivery =
        await deliveryService.cancelDelivery(id);

      return res.status(200).json({
        status: RESPONSE_STATUS.SUCCESS,
        message: "Entrega cancelada correctamente",
        payload: delivery,
      });
    } catch (error) {
      return next(error);
    }
  }

  async delete(req, res, next) {
    try {
      const { id } = req.params;

      await deliveryService.deleteDelivery(id);

      return res.status(200).json({
        status: RESPONSE_STATUS.SUCCESS,
        message: "Entrega eliminada correctamente",
      });
    } catch (error) {
      return next(error);
    }
  }
}

const deliveryController = new DeliveryController();

export default deliveryController;
