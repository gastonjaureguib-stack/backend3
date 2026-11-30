import { checkWritablePrimary, isConnected } from "../repositories/health.repository.js";

const shutdown = new AbortController();
let pendingProbe;

export function stopHealthChecks() {
  shutdown.abort();
}

export function canWrite() {
  if (shutdown.signal.aborted || !isConnected()) return false;

  pendingProbe ??= checkWritablePrimary(
    AbortSignal.any([AbortSignal.timeout(1000), shutdown.signal])
  ).catch(() => false).finally(() => { pendingProbe = undefined; });

  return pendingProbe;
}
