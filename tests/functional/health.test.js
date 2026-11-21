import { describe, it } from "mocha";
import { expect } from "chai";
import request from "supertest";
import mongoose from "mongoose";

import app from "../../src/app.js";
import config from "../../src/config/env.config.js";

describe("Health - Pruebas funcionales", () => {
  it("debe responder 200 con MongoDB conectado y 503 después de desconectar", async () => {
    try {
      await mongoose.connect(config.mongodbUri, { autoIndex: false, autoCreate: false });
      const response = await request(app).get("/health");

      expect(response.status).to.equal(200);
      expect(response.body).to.have.all.keys("status", "environment", "uptime", "timestamp");
      expect(response.body.status).to.equal("ok");
      expect(response.body.environment).to.equal("test");
      expect(response.body.uptime).to.be.a("number").and.at.least(0);
      expect(new Date(response.body.timestamp).toISOString()).to.equal(response.body.timestamp);
    } finally {
      await mongoose.disconnect();
    }

    const response = await request(app).get("/health");
    expect(response.status).to.equal(503);
    expect(response.body.status).to.equal("unavailable");
  });
});
