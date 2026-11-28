import mongoose from "mongoose";
import config from "../config/env.config.js";

const shutdown = new AbortController();
let pendingProbe;

export function stopHealthChecks() {
  shutdown.abort();
}

function canWrite() {
  if (shutdown.signal.aborted ||
      mongoose.connection.readyState !== mongoose.ConnectionStates.connected) return false;

  pendingProbe ??= mongoose.connection.db.command(
    { hello: 1, maxTimeMS: 750 },
    { signal: AbortSignal.any([AbortSignal.timeout(1000), shutdown.signal]) }
  ).then(
    (result) => result.isWritablePrimary === true && Boolean(result.setName),
    () => false
  ).finally(() => { pendingProbe = undefined; });

  return pendingProbe;
}

export const getHealth = async (req, res) => {
  const available = await canWrite();

  return res.status(available ? 200 : 503).json({
    status: available ? "ok" : "unavailable",
    environment: config.nodeEnv,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
};
