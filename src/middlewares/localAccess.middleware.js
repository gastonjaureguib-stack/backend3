import AppError from "../utils/AppError.js";

export function createRateLimiter(now = Date.now) {
  const requests = new Map();
  let windowEnd = 0;

  return (req, res, next) => {
    const time = now();
    if (time >= windowEnd) {
      requests.clear();
      windowEnd = time + 60000;
    }

    const count = requests.get(req.ip) ?? 0;
    if (count >= 120 || (!count && requests.size >= 10000)) {
      res.set("Retry-After", String(Math.ceil((windowEnd - time) / 1000)));
      return next(new AppError("RATE_LIMIT_EXCEEDED"));
    }

    requests.set(req.ip, count + 1);
    return next();
  };
}

export function localOnly(req, res, next) {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) {
    return next(new AppError("ROUTE_NOT_FOUND"));
  }
  return next();
}
