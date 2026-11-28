
import mongoose from "mongoose";
import app from "./app.js";
import config from "./config/env.config.js";
import { stopHealthChecks } from "./controllers/health.controller.js";
import logger from "./config/logger.config.js";

const startServer = async () => {
  try {
    await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });

    logger.info("Conexión a MongoDB establecida correctamente");

    const server = app.listen(config.port, config.nodeEnv === "production" ? "0.0.0.0" : "127.0.0.1");
    let stopping = false;

    async function shutdown(exitCode = 0) {
      if (stopping) return;
      stopping = true;
      stopHealthChecks();
      process.exitCode = exitCode;
      const deadline = setTimeout(() => {
        server.closeAllConnections();
        process.exit(exitCode || 1);
      }, 10000);
      deadline.unref();

      try {
        if (server.listening) {
          await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
          });
        }
        await mongoose.disconnect();
        logger.info("ShipNow detenido");
      } catch (error) {
        process.exitCode = 1;
        logger.error("Falló el cierre de ShipNow", { errorName: error.name });
      } finally {
        const finished = new Promise((resolve) => logger.once("finish", resolve));
        logger.end();
        await finished;
        logger.close();
        clearTimeout(deadline);
      }
    }

    process.once("SIGTERM", () => void shutdown());
    process.once("SIGINT", () => void shutdown());

    server.on("listening", () => {
      logger.info(
        `Servidor ShipNow escuchando en el puerto ${config.port}`
      );

      logger.debug(
        `Entorno de ejecución: ${config.nodeEnv}`
      );
    });

    server.on("error", (error) => {
      logger.fatal(
        `Error crítico al iniciar el servidor HTTP: ${error.message}`
      );

      void shutdown(1);
    });
  } catch (error) {
    logger.fatal(
      `Error crítico al conectar con MongoDB (${error.name})`
    );

    process.exitCode = 1;
  }
};

startServer();
