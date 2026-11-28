
import { open, write, close } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import winston from "winston";
import config from "./env.config.js";

const { combine, timestamp, printf, errors, colorize } = winston.format;

const levels = {
  fatal: 0,
  error: 1,
  warning: 2,
  info: 3,
  http: 4,
  debug: 5,
};

const colors = {
  fatal: "red bold",
  error: "red",
  warning: "yellow",
  info: "green",
  http: "cyan",
  debug: "magenta",
};

winston.addColors(colors);

const logFormat = printf((info) => {
  const { timestamp, level, message, stack, ...metadata } = info;

  const details = Object.fromEntries(
    Object.entries(metadata).filter(
      ([key]) => key !== "splat"
    )
  );

  const metadataText =
    Object.keys(details).length > 0
      ? ` ${JSON.stringify(details)}`
      : "";

  return `${timestamp} [${level}] ${stack || message}${metadataText}`;
});

const fileFormat = combine(
  errors({ stack: true }),
  timestamp(),
  winston.format.json()
);

const consoleFormat = combine(
  errors({ stack: true }),
  timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  colorize({ level: true }),
  logFormat
);

const fileOptions = {
  dirname: config.nodeEnv === "test" ? join(tmpdir(), "shipnow-logs-" + randomUUID()) : "logs",
  maxsize: 10 * 1024 * 1024,
  maxFiles: 14,
  tailable: true,
  format: fileFormat,
};

function reportLogFailure(error) {
  process.stderr.write("ShipNow: fallo de logging (" + (error.code ?? error.name) + ")\n");
}

export function createLogFile(filename, level, overrides = {}) {
  function report(callback) {
    return (error, ...results) => {
      if (error) reportLogFailure(error);
      callback(error, ...results);
    };
  }

  return new winston.transports.File({
    ...fileOptions,
    ...overrides,
    filename,
    level,
    options: {
      flags: "a",
      fs: {
        open: (path, flags, mode, callback) => open(path, flags, mode, report(callback)),
        write: (fd, buffer, offset, length, position, callback) =>
          write(fd, buffer, offset, length, position, report(callback)),
        close,
      },
    },
  });
}

const transports = [
  createLogFile("error.log", "error"),
  createLogFile("combined.log", config.logLevel),
];

if (config.nodeEnv === "development") {
  transports.push(new winston.transports.Console({
    level: config.logLevel,
    format: consoleFormat,
  }));
}

const logger = winston.createLogger({
  levels,
  level: config.logLevel,
  transports,
});

logger.on("error", reportLogFailure);

export default logger;
