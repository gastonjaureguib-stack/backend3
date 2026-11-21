import request from "supertest";
import mongoose from "mongoose";

import app from "../../src/app.js";
import config from "../../src/config/env.config.js";
import logger from "../../src/config/logger.config.js";

try {
  if (config.nodeEnv !== "production" || mongoose.connection.readyState !== 0) {
    throw new Error("El proceso de Logger no está aislado correctamente");
  }

  const client = request(app);
  const response = await client.get("/api/logger/test");
  const restricted = await Promise.all([
    ...["users", "drivers", "products", "orders", "deliveries"]
      .map((resource) => client.get("/api/mocks/" + resource)),
    client.post("/api/mocks/seed"),
  ]);
  const docs = await client.get("/api/docs/");
  const specification = await client.get("/api/docs/swagger-ui-init.js");
  const health = await client.get("/health");

  process.stdout.write(
    "SHIPNOW_LOGGER_RESULT=" + JSON.stringify({
      nodeEnv: config.nodeEnv,
      connectionState: mongoose.connection.readyState,
      status: response.status,
      body: response.body,
      restricted: restricted.map(({ status, body }) => ({ status, code: body.code })),
      docsStatus: docs.status,
      specificationStatus: specification.status,
      hasRelativeServer: specification.text.includes('"url": "/"'),
      hasHealthPath: specification.text.includes('"/health"'),
      hasInternalPaths: /"\/api\/(mocks|logger)\//.test(specification.text),
      healthStatus: health.status,
      health: health.body,
    }) + "\n"
  );
} finally {
  await new Promise((resolve, reject) => {
    logger.once("error", reject);
    logger.end(resolve);
  });
  logger.close();
}
