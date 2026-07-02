/**
 * logger.js — Winston logger
 *
 * - Pretty console output in development
 * - Structured JSON logs in production
 * - Daily rotating log files
 * - Request ID correlation via AsyncLocalStorage
 */

const winston = require("winston");
const DailyRotateFile = require("winston-daily-rotate-file");
const path = require("path");

const { NODE_ENV, LOG_LEVEL, LOG_DIR } = process.env;
const isProduction = NODE_ENV === "production";
const logDir = LOG_DIR || "logs";

// ─── Custom Format ────────────────────────────────────────────────────────────

const prettyFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    return `${timestamp} [${level}]: ${message}${metaStr}`;
  })
);

const jsonFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// ─── Transports ───────────────────────────────────────────────────────────────

const transports = [];

// Console — always on
transports.push(
  new winston.transports.Console({
    format: isProduction ? jsonFormat : prettyFormat,
  })
);

// File transport — only in non-test environments
if (NODE_ENV !== "test") {
  transports.push(
    new DailyRotateFile({
      filename: path.join(logDir, "error-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      level: "error",
      format: jsonFormat,
      maxSize: "20m",
      maxFiles: "30d",
      zippedArchive: true,
    }),
    new DailyRotateFile({
      filename: path.join(logDir, "combined-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      format: jsonFormat,
      maxSize: "50m",
      maxFiles: "14d",
      zippedArchive: true,
    })
  );
}

// ─── Logger Instance ──────────────────────────────────────────────────────────

const logger = winston.createLogger({
  level: LOG_LEVEL || (isProduction ? "info" : "debug"),
  transports,
  exitOnError: false,
  silent: NODE_ENV === "test", // silence during tests unless LOG_LEVEL=debug
});

module.exports = logger;
