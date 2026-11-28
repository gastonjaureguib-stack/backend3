import { after, before, describe, it } from "mocha";
import { expect } from "chai";
import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { once } from "node:events";
import { discardFiles } from "../../src/utils/file.utils.js";
import { randomUUID } from "node:crypto";
import app from "../../src/app.js";
import config from "../../src/config/env.config.js";
import swagger from "../../src/config/swagger.config.js";
import { createRateLimiter, localOnly } from "../../src/middlewares/localAccess.middleware.js";
import errorHandler from "../../src/middlewares/error.middleware.js";
import User from "../../src/models/user.model.js";
import Product from "../../src/models/product.model.js";
import Order from "../../src/models/order.model.js";
import Delivery from "../../src/models/delivery.model.js";

describe("Cierre de preentrega 8", () => {
  it("aplica cupo concurrente, ignora X-Forwarded-For y reinicia la ventana", async () => {
    let time = 100;
    const limiter = express();
    limiter.get("/", createRateLimiter(() => time), (req, res) => res.sendStatus(200));
    limiter.use(errorHandler);
    const server = limiter.listen(0, "127.0.0.1");
    try {
      await once(server, "listening");
      const http = request(server);
      const responses = await Promise.all(Array.from({ length: 121 }, (_, i) =>
        http.get("/").set("X-Forwarded-For", "192.0.2." + (i + 1))));
      expect(responses.filter(({ status }) => status === 200)).to.have.lengthOf(120);
      const rejected = responses.find(({ status }) => status === 429);
      expect(rejected.headers["retry-after"]).to.equal("60");
      const documented = swagger.paths["/api/products"].get.responses[429];
      expect(documented.headers["Retry-After"].schema.type).to.equal("integer");
      expect(documented.content["application/json"].examples.RATE_LIMIT_EXCEEDED.value)
        .to.deep.equal(rejected.body);
      time += 60000;
      expect((await http.get("/")).status).to.equal(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("acota las claves del limitador y decide loopback por el socket", () => {
    const limiter = createRateLimiter(() => 1);
    const res = { set() {} };
    for (let i = 0; i < 10000; i++) {
      limiter({ ip: String(i) }, res, (error) => expect(error).to.equal(undefined));
    }
    limiter({ ip: "next" }, res, (error) => expect(error.statusCode).to.equal(429));
    limiter({ ip: "0" }, res, (error) => expect(error).to.equal(undefined));
    localOnly({ socket: { remoteAddress: "192.0.2.10" }, headers: { "x-forwarded-for": "127.0.0.1" } },
      res, (error) => expect(error.statusCode).to.equal(404));
    localOnly({ socket: { remoteAddress: "::ffff:127.0.0.1" } },
      res, (error) => expect(error).to.equal(undefined));
  });

  describe("MongoDB aislado", () => {
    const http = request(app);
    const refs = new Map([[Delivery, []], [Order, []], [Product, []], [User, []]]);
    const ownedFiles = [];
    const max = Number.MAX_SAFE_INTEGER;
    const keep = (model, value) => { refs.get(model).push(value._id); return value._id; };

    async function createUser(role = "user") {
      const record = await User.create({
        email: randomUUID() + "@example.invalid", firstName: "Fixture", lastName: "Cierre",
        password: "fixture", role,
      });
      return keep(User, record);
    }

    async function product(stock, price = 1, category = "closure") {
      const res = await http.post("/api/products").send({
        name: "Cierre product", description: "Synthetic closure product", category, stock, price,
      });
      expect(res.status, JSON.stringify(res.body)).to.equal(201);
      keep(Product, res.body.payload);
      return res.body.payload;
    }

    async function order(user, products) {
      const res = await http.post("/api/orders").send({ user, products });
      if (res.status === 201) keep(Order, res.body.payload);
      return res;
    }

    const cancel = (id) => http.patch("/api/orders/" + id).send({ status: "cancelled" });
    const adjust = (id, adjustment) => http.patch("/api/products/" + id + "/stock").send({ adjustment });

    before(async () => {
      if (config.nodeEnv !== "test") throw new Error("Se requiere entorno de test");
      await mongoose.connect(config.mongodbUri);
      if (mongoose.connection.name !== "shipnow_test") throw new Error("Base de QA inesperada");
      await Promise.all([...refs.keys()].map((model) => model.init()));
    });

    after(async () => {
      try {
        if (config.nodeEnv === "test" && mongoose.connection.name === "shipnow_test") {
          for (const [model, ids] of refs) if (ids.length) await model.deleteMany({ _id: { $in: ids } });
        }
      } finally {
        await discardFiles(ownedFiles);
        await mongoose.disconnect();
      }
    });

    it("respeta el límite exacto incluyendo reservas y devuelve stock al cancelar", async () => {
      const user = await createUser();
      const item = await product(max - 1);
      const result = await order(user, [{ product: item._id, quantity: 1 }]);
      expect(result.status).to.equal(201);
      expect((await adjust(item._id, 1)).body.payload.stock).to.equal(max - 1);
      const overflow = await adjust(item._id, 1);
      expect(overflow.status).to.equal(409);
      expect(overflow.body.code).to.equal("STOCK_LIMIT_EXCEEDED");
      expect((await cancel(result.body.payload._id)).status).to.equal(200);
      expect((await Product.findById(item._id)).stock).to.equal(max);
    });

    it("revierte el estado y la primera devolución si falla una devolución de stock legado", async () => {
      const user = await createUser();
      const first = await product(2);
      const second = await product(2);
      const result = await order(user, [
        { product: first._id, quantity: 1 }, { product: second._id, quantity: 1 },
      ]);
      expect(result.status).to.equal(201);
      await Product.updateOne({ _id: second._id }, { stock: max });
      const cancellation = await cancel(result.body.payload._id);
      expect(cancellation.status).to.equal(409);
      expect(cancellation.body.code).to.equal("STOCK_LIMIT_EXCEEDED");
      expect((await Product.findById(first._id)).stock).to.equal(1);
      expect((await Product.findById(second._id)).stock).to.equal(max);
      expect((await Order.findById(result.body.payload._id)).status).to.equal("pending");
    });

    it("serializa ajustes y devoluciones al competir por el último lugar de inventario", async () => {
      const user = await createUser();
      const item = await product(max - 1);
      const result = await order(user, [{ product: item._id, quantity: 1 }]);
      expect(result.status).to.equal(201);
      const [plusOne, cancelled] = await Promise.all([
        adjust(item._id, 1), cancel(result.body.payload._id),
      ]);
      expect([plusOne.status, cancelled.status]).to.deep.equal([200, 200]);
      expect((await Product.findById(item._id)).stock).to.equal(max);
    });

    it("redondea las mitades, suma en centavos y limita precio, cantidades y total", async () => {
      const user = await createUser();
      const first = await product(3, 10.075);
      const second = await product(2, 0.105);
      expect([first.price, second.price]).to.deep.equal([10.08, 0.11]);
      const result = await order(user, [
        { product: first._id, quantity: 2 }, { product: second._id, quantity: 1 },
      ]);
      expect(result.status).to.equal(201);
      expect(result.body.payload.total).to.equal(20.27);
      expect(result.body.payload.products.map(({ unitPrice }) => unitPrice)).to.deep.equal([10.08, 0.11]);

      const legacy = await Order.create({ user, products: [{ product: first._id, quantity: 1 }], total: 10 });
      keep(Order, legacy);
      const old = await http.get("/api/orders/" + legacy.id);
      expect(old.body.payload.products[0]).not.to.have.property("unitPrice");
      expect(old.body.payload.total).to.equal(10);

      const huge = await http.patch("/api/products/" + first._id).send({ price: 1e307 });
      expect(huge.status).to.equal(400);
      expect(huge.body.code).to.equal("MONEY_OUT_OF_RANGE");
      const expensive = await product(max, 1e12);
      const overflow = await order(user, [{ product: expensive._id, quantity: max }]);
      expect(overflow.status).to.equal(400);
      expect(overflow.body.code).to.equal("MONEY_OUT_OF_RANGE");
      expect((await Product.findById(expensive._id)).stock).to.equal(max);
      const exact = await order(user, [{ product: expensive._id, quantity: 1 }]);
      expect(exact.status).to.equal(201);
      expect(exact.body.payload.total).to.equal(1e12);
    });

    it("permite resolver un envío cancelado y repone el stock exactamente una vez", async () => {
      const user = await createUser();
      const item = await product(2);
      const created = await order(user, [{ product: item._id, quantity: 1 }]);
      const id = created.body.payload._id;
      expect((await http.patch("/api/orders/" + id).send({ status: "processing" })).status).to.equal(200);
      const shipment = await http.post("/api/deliveries").send({ order: id, deliveryAddress: "Fixture address" });
      expect(shipment.status).to.equal(201);
      const delivery = keep(Delivery, shipment.body.payload);
      expect((await cancel(id)).status).to.equal(409);
      expect((await http.patch("/api/orders/" + id).send({ status: "shipped" })).status).to.equal(200);
      expect((await http.patch("/api/deliveries/" + delivery + "/cancel")).status).to.equal(200);
      const result = await Promise.all([cancel(id), cancel(id)]);
      expect(result.map(({ status }) => status).sort()).to.deep.equal([200, 409]);
      expect((await Product.findById(item._id)).stock).to.equal(2);
      expect((await Delivery.findById(delivery)).status).to.equal("cancelled");
    });

    it("conserva coherencia al crear un pedido mientras se elimina el usuario", async () => {
      const user = await createUser();
      const item = await product(2);
      const [removed, created] = await Promise.all([
        http.delete("/api/users/" + user),
        order(user, [{ product: item._id, quantity: 1 }]),
      ]);
      const pair = [removed.status, created.status];
      expect([[200, 404], [409, 201]]).to.deep.include(pair);
      expect(Boolean(await Order.exists({ user }))).to.equal(created.status === 201);
      expect(Boolean(await User.exists({ _id: user }))).to.equal(created.status === 201);
    });

    it("coordina la asignación con el borrado del repartidor y dos actualizaciones de entrega", async () => {
      const user = await createUser();
      const driver = await createUser("driver");
      const item = await product(2);
      const created = await order(user, [{ product: item._id, quantity: 1 }]);
      const id = created.body.payload._id;
      expect((await http.patch("/api/orders/" + id).send({ status: "processing" })).status).to.equal(200);
      const shipment = await http.post("/api/deliveries").send({ order: id, deliveryAddress: "Fixture address" });
      expect(shipment.status).to.equal(201);
      const delivery = keep(Delivery, shipment.body.payload);
      const [removed, assigned] = await Promise.all([
        http.delete("/api/users/" + driver),
        http.patch("/api/deliveries/" + delivery).send({ driver, status: "assigned" }),
      ]);
      expect([[200, 404], [409, 200]]).to.deep.include([removed.status, assigned.status]);
      const stored = await Delivery.findById(delivery);
      expect(Boolean(stored.driver)).to.equal(assigned.status === 200);
      if (stored.driver) expect(await User.exists({ _id: stored.driver })).not.to.equal(null);
      const outcomes = await Promise.all(Array.from({ length: 2 }, () =>
        http.patch("/api/deliveries/" + delivery + "/cancel")));
      expect(outcomes.map(({ status }) => status).sort()).to.deep.equal([200, 409]);
    });

    it("mantiene separados el seguimiento y el detalle, con los campos que describe Swagger", async () => {
      const user = await createUser();
      const driver = await createUser("driver");
      const before = (await User.findById(user)).updatedAt.getTime();
      const first = await product(4);
      const second = await product(4);
      const created = await order(user, [
        { product: first._id, quantity: 1 }, { product: second._id, quantity: 2 },
      ]);
      const id = created.body.payload._id;
      expect((await User.findById(user)).updatedAt.getTime()).to.equal(before);
      await Order.updateOne({ _id: id }, { status: "delivered" });
      const delivery = await Delivery.create({ order: id, driver, status: "delivered", deliveryAddress: "Fixture address" });
      keep(Delivery, delivery);
      const pdf = Buffer.from("%PDF-1.4");
      const uploaded = await http.post("/api/deliveries/" + delivery.id + "/receipts")
        .attach("receipt", pdf, { filename: "fixture.pdf", contentType: "application/pdf" });
      expect(uploaded.status).to.equal(201);
      ownedFiles.push(uploaded.body.payload.path);
      const tracking = await http.get("/api/deliveries/order/" + id);
      const detail = await http.get("/api/deliveries/" + delivery.id);
      expect([tracking.status, detail.status]).to.deep.equal([200, 200]);
      expect(tracking.body.payload.driver._id).to.equal(String(driver));
      expect(tracking.body.payload.order).to.have.all.keys("_id", "status", "priority", "total");
      expect(tracking.body.payload).not.to.have.property("receipts");
      expect(detail.body.payload.order.products).to.have.lengthOf(2);
      expect(detail.body.payload.receipts[0]._id).to.equal(uploaded.body.payload._id);
      expect((await cancel(id)).status).to.equal(409);

      for (const [path, payload] of [
        ["/api/deliveries/order/{orderId}", tracking.body.payload],
        ["/api/deliveries/{id}", detail.body.payload],
      ]) {
        const ref = swagger.paths[path].get.responses[200].content["application/json"].schema.properties.payload.$ref;
        const schema = swagger.components.schemas[ref.split("/").at(-1)];
        expect(payload).to.include.all.keys(schema.required);
        expect(Object.keys(payload)).to.have.members(Object.keys(schema.properties));
      }
    });
  });
});
