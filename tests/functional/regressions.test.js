import { after, before, describe, it } from "mocha";
import { expect } from "chai";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../src/app.js";
import config from "../../src/config/env.config.js";
import swagger from "../../src/config/swagger.config.js";
import errors from "../../src/utils/errorDictionary.js";
import User from "../../src/models/user.model.js";
import Product from "../../src/models/product.model.js";
import Order from "../../src/models/order.model.js";
import Delivery from "../../src/models/delivery.model.js";
import deliveryRepository from "../../src/repositories/delivery.repository.js";

describe("Regresiones de preentrega 8", () => {
  it("traduce errores del parser y añade una correlación a la respuesta", async () => {
    for (const [type, body, status, code, message] of [
      ["application/json", "{", 400, "INVALID_JSON", "El cuerpo JSON no es válido"],
      ["application/json", JSON.stringify({ text: "a".repeat(102401) }), 413, "PAYLOAD_TOO_LARGE", "El cuerpo supera el tamaño permitido"],
      ["text/plain", "body", 415, "UNSUPPORTED_MEDIA_TYPE", "El tipo o la codificación del cuerpo no se admite"],
    ]) {
      const response = await request(app).post("/api/users").set("Content-Type", type).send(body);
      expect(response.status).to.equal(status);
      expect(response.body.code).to.equal(code);
      expect(response.body.message).to.equal(message);
      expect(response.headers["x-request-id"]).to.match(/^[0-9a-f-]{36}$/);
      expect(response.headers["x-content-type-options"]).to.equal("nosniff");
    }
  });

  it("rechaza claves desconocidas, Bcrypt truncado y mocks fuera de rango", async () => {
    const user = { firstName: "Ship", lastName: "Now", email: "test@example.test" };
    expect((await request(app).post("/api/users").send({ ...user, password: "validpass", role: "driver" })).status).to.equal(400);
    expect((await request(app).post("/api/users").send({ ...user, password: "ñ".repeat(37) })).status).to.equal(400);
    expect((await request(app).get("/api/users?unknown=1")).status).to.equal(400);
    expect((await request(app).get("/api/mocks/users?qty=51")).status).to.equal(400);
  });

  it("rechaza ObjectIds equivalentes y pedidos de más de 50 líneas", async () => {
    const user = "aaaaaaaaaaaaaaaaaaaaaaaa";
    const product = "bbbbbbbbbbbbbbbbbbbbbbbb";
    for (const products of [
      [{ product, quantity: 1 }, { product: product.toUpperCase(), quantity: 1 }],
      Array.from({ length: 51 }, (_, i) => ({ product: (i + 1).toString(16).padStart(24, "0"), quantity: 1 })),
    ]) {
      expect((await request(app).post("/api/orders").send({ user, products })).status).to.equal(400);
    }
  });

  it("verifica códigos y mensajes de error publicados en OpenAPI", () => {
    for (const item of Object.values(swagger.paths)) {
      for (const operation of Object.values(item)) {
        for (const [status, response] of Object.entries(operation.responses ?? {})) {
          const json = response.content?.["application/json"];
          for (const example of [json?.example, ...Object.values(json?.examples ?? {}).map(({ value }) => value)]) {
            if (!example?.code) continue;
            expect(errors[example.code]?.statusCode, example.code).to.equal(Number(status));
            if (example.code === "VALIDATION_ERROR") {
              expect(response.description).to.include("puede variar");
            } else {
              const expected = Number(status) >= 500 ? errors.INTERNAL_SERVER_ERROR : errors[example.code];
              expect(example.message, example.code).to.equal(expected.message);
            }
          }
        }
      }
    }
    expect(swagger.paths["/api/deliveries/{id}"].delete.responses).not.to.have.property("200");
  });

  it("interrumpe el inicio ante variables obligatorias inválidas", async () => {
    const server = fileURLToPath(new URL("../../src/server.js", import.meta.url));
    const execute = promisify(execFile);
    const valid = { ...process.env, NODE_ENV: "production", PORT: "8080", MONGODB_URI: config.mongodbUri };
    for (const [override, message] of [
      [{ PORT: "" }, "Falta la variable de entorno requerida: PORT"],
      [{ PORT: "65536" }, "PORT debe ser un número entero"],
      [{ MONGODB_URI: "invalid" }, "MONGODB_URI no es una URI de MongoDB válida"],
    ]) {
      let failure;
      try {
        await execute(process.execPath, [server], { env: { ...valid, ...override }, timeout: 5000 });
      } catch (error) {
        failure = error;
      }
      expect(failure?.code).to.equal(1);
      expect(failure.stderr).to.include(message);
    }
  });

  describe("MongoDB", () => {
    const ids = new Map([[User, []], [Product, []], [Order, []], [Delivery, []]]);

    before(async () => {
      await mongoose.connect(config.mongodbUri);
      if (config.nodeEnv !== "test" || mongoose.connection.name !== "shipnow_test") {
        throw new Error("La suite requiere shipnow_test");
      }
      await Promise.all([...ids.keys()].map((model) => model.init()));
    });

    after(async () => {
      try {
        if (config.nodeEnv === "test" && mongoose.connection.name === "shipnow_test") {
          for (const [model, ownIds] of [...ids].reverse()) {
            if (ownIds.length) await model.deleteMany({ _id: { $in: ownIds } });
          }
        }
      } finally {
        await mongoose.disconnect();
      }
    });

    it("mantiene unicidad concurrente, conserva precios y protege al usuario referenciado", async () => {
      const email = "ship-" + new mongoose.Types.ObjectId() + "@example.test";
      const payload = { firstName: "Ship", lastName: "Now", email, password: "demo1234" };
      const results = await Promise.all(Array.from({ length: 2 }, () => request(app).post("/api/users").send(payload)));
      for (const result of results) if (result.status === 201) ids.get(User).push(result.body.payload._id);
      expect(results.map(({ status }) => status).sort()).to.deep.equal([201, 409]);

      const [user] = ids.get(User);
      const product = await Product.create({ name: "Maceta", description: "Maceta de prueba", category: "Jardín", price: 12.5, stock: 1 });
      ids.get(Product).push(product._id);
      const orders = await Promise.all(Array.from({ length: 2 }, () => request(app).post("/api/orders").send({
        user, products: [{ product: product.id, quantity: 1 }],
      })));
      for (const result of orders) if (result.status === 201) ids.get(Order).push(result.body.payload._id);
      expect(orders.map(({ status }) => status).sort()).to.deep.equal([201, 409]);
      expect((await Product.findById(product.id)).stock).to.equal(0);
      await Product.updateOne({ _id: product.id }, { price: 20 });
      const detail = await request(app).get("/api/orders/" + ids.get(Order)[0]);
      expect(detail.body.payload.products[0].unitPrice).to.equal(12.5);
      expect(detail.body.payload.total).to.equal(12.5);
      expect((await request(app).delete("/api/users/" + user)).body.code).to.equal("USER_IN_USE");
    });

    it("revierte el seed si falla la última colección", async () => {
      const collections = [...ids.keys()];
      const before = await Promise.all(collections.map((model) => model.countDocuments()));
      const original = deliveryRepository.createMany;
      deliveryRepository.createMany = async () => { throw new Error("fallo simulado"); };
      try {
        expect((await request(app).post("/api/mocks/seed?qty=1")).body.code).to.equal("MOCK_SEED_FAILED");
        expect(await Promise.all(collections.map((model) => model.countDocuments()))).to.deep.equal(before);
      } finally {
        delete deliveryRepository.createMany;
        expect(deliveryRepository.createMany).to.equal(original);
      }
    });

    it("mantiene la paginación y los filtros en los cuatro listados", async () => {
      for (const route of ["users?role=user", "products?status=available", "orders?status=pending", "deliveries?status=pending"]) {
        const response = await request(app).get("/api/" + route + "&page=1&limit=1");
        expect(response.status, route).to.equal(200);
        expect(response.body.payload.length).to.be.at.most(1);
        expect(response.body.pagination).to.include({ page: 1, limit: 1 });
      }
    });
  });
});
