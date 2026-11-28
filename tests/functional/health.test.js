import { describe, it } from "mocha";
import { expect } from "chai";
import request from "supertest";
import mongoose from "mongoose";

import app from "../../src/app.js";
import config from "../../src/config/env.config.js";

describe("Health - Pruebas funcionales", () => {
  it("cancela la sonda compartida y recupera el siguiente 200", async () => {
    await mongoose.connect(config.mongodbUri, { autoIndex: false, autoCreate: false });
    const db = mongoose.connection.db;
    const original = db.command;
    let commands = 0;
    let aborted = 0;
    try {
      db.command = (_query, { signal }) => {
        commands++;
        return new Promise((resolve, reject) => signal.addEventListener("abort", () => {
          aborted++;
          reject(signal.reason);
        }, { once: true }));
      };
      const http = request(app);
      const attempts = await Promise.all([http.get("/health"), http.get("/health")]);
      expect(attempts.map(({ status }) => status)).to.deep.equal([503, 503]);
      expect(commands).to.equal(1);
      expect(aborted).to.equal(1);
      db.command = original;
      expect((await http.get("/health")).status).to.equal(200);
    } finally {
      db.command = original;
      await mongoose.disconnect();
    }
  });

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
