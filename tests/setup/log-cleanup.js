import { once } from "node:events";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, resolve } from "node:path";

export const mochaHooks = {
  async afterAll() {
    const { default: config } = await import("../../src/config/env.config.js");
    if (config.nodeEnv !== "test") return;

    const { default: logger } = await import("../../src/config/logger.config.js");
    const directories = new Set(logger.transports.map((transport) => resolve(transport.dirname)));
    const finished = once(logger, "finish");
    logger.end();
    await finished;
    logger.close();

    for (const directory of directories) {
      if (dirname(directory) !== resolve(tmpdir()) ||
          !/^shipnow-logs-[0-9a-f-]{36}$/.test(basename(directory))) {
        throw new Error("Directorio de logs de prueba inesperado");
      }
      await rm(directory, { recursive: true, force: true, maxRetries: 5 });
    }
  },
};
