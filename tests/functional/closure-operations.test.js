import { describe, it } from "mocha";
import { expect } from "chai";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import winston from "winston";
import config from "../../src/config/env.config.js";
import { createLogFile } from "../../src/config/logger.config.js";

const execute = promisify(execFile);

async function temporary(prefix, use) {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  try {
    await use(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe("Cierre operativo preentrega 8", () => {
  it("rota por tamaño y elimina rotaciones anteriores tras alcanzar la retención", async () => {
    await temporary("shipnow-rotation-", async (dirname) => {
      const file = createLogFile("rotation.log", "info", { dirname, maxsize: 180, maxFiles: 3 });
      const logger = winston.createLogger({ transports: [file] });
      await once(file, "open");
      for (let i = 0; i < 12; i++) {
        const opened = once(file, "open");
        logger.info("event-" + i + "-" + "x".repeat(190));
        await opened;
      }
      const finish = once(logger, "finish");
      logger.end();
      await finish;
      logger.close();
      const files = await readdir(dirname);
      expect(files).to.have.lengthOf(3);
      const contents = (await Promise.all(files.map((name) => readFile(join(dirname, name), "utf8")))).join("");
      expect(contents).to.include("event-11-");
      expect(contents).not.to.include("event-0-");
    });
  });

  it("informa un fallo real al abrir el archivo sin repetir el path", async () => {
    await temporary("shipnow-log-failure-", async (dirname) => {
      await mkdir(join(dirname, "blocked.log"));
      const original = process.stderr.write;
      let output = "";
      process.stderr.write = (message) => { output += message; return true; };
      const file = createLogFile("blocked.log", "error", { dirname });
      const logger = winston.createLogger({ transports: [file] });
      try {
        logger.error("synthetic write failure");
        const deadline = Date.now() + 1500;
        while (!output.includes("fallo de logging") && Date.now() < deadline) await delay(20);
        expect(output).to.include("fallo de logging");
        expect(output).not.to.include(dirname);
      } finally {
        logger.close();
        file.destroy();
        process.stderr.write = original;
      }
    });
  });

  for (const signal of ["SIGTERM", "SIGINT"]) {
    it("drena HTTP y cancela el health activo con " + signal, async () => {
      await temporary("shipnow-shutdown-", async (cwd) => {
        const listener = createServer().listen(0, "127.0.0.1");
        await once(listener, "listening");
        const { port } = listener.address();
        await new Promise((resolve) => listener.close(resolve));
        const script = fileURLToPath(new URL("../setup/shutdown-probe.js", import.meta.url));
        const { stdout } = await execute(process.execPath, [script, signal], {
          cwd, timeout: 12000, windowsHide: true,
          env: { ...process.env, NODE_ENV: "production", PORT: String(port), MONGODB_URI: config.mongodbUri },
        });
        expect(stdout).to.include("DRAIN_OK " + signal);
        expect(await readFile(join(cwd, "logs", "combined.log"), "utf8")).to.include("ShipNow detenido");
      });
    });
  }
});
