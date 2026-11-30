import { describe, it } from "mocha";
import { expect } from "chai";
import request from "supertest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

import app from "../../src/app.js";
import config from "../../src/config/env.config.js";
import logger from "../../src/config/logger.config.js";

const execFileAsync = promisify(execFile);

async function findLogEvent(filename, matches) {
  const transport = logger.transports.find((item) => item.filename === filename);
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const contents = await readFile(join(transport.dirname, filename), "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return "";
    });
    const lastCompleteLine = contents.lastIndexOf("\n");
    const event = contents.slice(0, Math.max(0, lastCompleteLine))
      .split("\n").filter(Boolean).map((line) => JSON.parse(line)).find(matches);
    if (event) return event;
    await delay(25);
  }
}

describe("Logger - Pruebas funcionales", () => {
  it("debe responder con los seis niveles y sus prioridades en test", async () => {
    expect(config.nodeEnv).to.equal("test");

    const response = await request(app).get("/api/logger/test");

    expect(response.status).to.equal(200);
    expect(response.headers["content-type"]).to.include("application/json");
    expect(response.body).to.deep.equal({
      status: "success",
      message: "Prueba del logger ejecutada correctamente",
      levels: ["debug", "http", "info", "warning", "error", "fatal"],
    });
    expect(logger.levels).to.deep.equal({
      fatal: 0,
      error: 1,
      warning: 2,
      info: 3,
      http: 4,
      debug: 5,
    });
  });

  it("registra JSON estructurado con el ID de la respuesta sin datos de la consulta", async () => {
    const response = await request(app).get("/api/no-existe?private=never-print-this");
    const requestId = response.headers["x-request-id"];
    const event = await findLogEvent("combined.log", (entry) => entry.requestId === requestId);
    expect(event).to.include({ code: "ROUTE_NOT_FOUND", requestId, statusCode: 404, level: "warning" });
    expect(new Date(event.timestamp).toISOString()).to.equal(event.timestamp);
    expect(JSON.stringify(event)).not.to.include("never-print-this");
  });

  it("escribe errores en ambos archivos y actividad general solo en combined.log", async () => {
    const marker = "Regresión de los transportes de archivo";
    logger.info(marker);
    logger.error(marker);
    const events = await Promise.all([
      findLogEvent("combined.log", (entry) => entry.message === marker && entry.level === "info"),
      findLogEvent("combined.log", (entry) => entry.message === marker && entry.level === "error"),
      findLogEvent("error.log", (entry) => entry.message === marker && entry.level === "error"),
    ]);
    expect(events.map((entry) => entry?.level)).to.deep.equal(["info", "error", "error"]);
    const transport = logger.transports.find((item) => item.filename === "error.log");
    const contents = await readFile(join(transport.dirname, transport.filename), "utf8");
    const matching = contents.trim().split("\n").map((line) => JSON.parse(line))
      .filter((entry) => entry.message === marker);
    expect(matching.map((entry) => entry.level)).to.deep.equal(["error"]);
  });

  it("debe restringir Logger y Mocks y mantener Swagger y health en production", async () => {
    const directory = await mkdtemp(join(tmpdir(), "shipnow-logger-"));
    const helper = fileURLToPath(
      new URL("../setup/logger-production.js", import.meta.url)
    );

    try {
      const { stdout } = await execFileAsync(process.execPath, [helper], {
        cwd: directory,
        env: {
          ...process.env,
          NODE_ENV: "production",
          NODE_OPTIONS: "",
          PORT: "3001",
          MONGODB_URI:
            "mongodb://127.0.0.1:27017/shipnow_test?replicaSet=rs0",
        },
        timeout: 10000,
        windowsHide: true,
      });

      const prefix = "SHIPNOW_LOGGER_RESULT=";
      const line = stdout.split(/\r?\n/).find((item) => item.startsWith(prefix));

      expect(line).to.be.a("string");

      const result = JSON.parse(line.slice(prefix.length));

      expect(result.nodeEnv).to.equal("production");
      expect(result.connectionState).to.equal(0);
      expect(result.status).to.equal(404);
      expect(result.body).to.deep.equal({
        status: "error",
        code: "ROUTE_NOT_FOUND",
        message: "Ruta no encontrada",
      });
      expect(result.restricted).to.deep.equal(
        Array.from({ length: 6 }, () => ({ status: 404, code: "ROUTE_NOT_FOUND" }))
      );
      expect(result.docsStatus).to.equal(200);
      expect(result.specificationStatus).to.equal(200);
      expect(result.hasRelativeServer).to.equal(true);
      expect(result.hasHealthPath).to.equal(true);
      expect(result.hasInternalPaths).to.equal(false);
      expect(result.healthStatus).to.equal(503);
      expect(result.health).to.have.all.keys("status", "environment", "uptime", "timestamp");
      expect(result.health.status).to.equal("unavailable");
      expect(result.health.environment).to.equal("production");
      expect(config.nodeEnv).to.equal("test");
      expect(process.env.NODE_ENV).to.equal("test");
    } finally {
      if (
        dirname(resolve(directory)) !== resolve(tmpdir()) ||
        !basename(directory).startsWith("shipnow-logger-")
      ) {
        throw new Error("Directorio temporal de Logger inesperado");
      }

      await rm(directory, { recursive: true, force: true });
    }
  });
});
