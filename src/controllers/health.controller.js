import mongoose from "mongoose";
import config from "../config/env.config.js";

export const getHealth = (req, res) => {
  const available = mongoose.connection.readyState === mongoose.ConnectionStates.connected;

  return res.status(available ? 200 : 503).json({
    status: available ? "ok" : "unavailable",
    environment: config.nodeEnv,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
};
