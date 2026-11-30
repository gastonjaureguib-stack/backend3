import config from "../config/env.config.js";
import { canWrite } from "../services/health.service.js";

export const getHealth = async (req, res) => {
  const available = await canWrite();

  return res.status(available ? 200 : 503).json({
    status: available ? "ok" : "unavailable",
    environment: config.nodeEnv,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
};
