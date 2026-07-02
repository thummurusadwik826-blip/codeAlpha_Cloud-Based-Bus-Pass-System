/**
 * requestLogger.js — HTTP request/response logging middleware
 * Attaches a unique X-Request-ID to each request for distributed tracing.
 */

const { v4: uuidv4 } = require("uuid");
const logger = require("../utils/logger");

const requestLogger = (req, res, next) => {
  // Assign or forward a request ID (ALB/API Gateway may provide one)
  const requestId = req.headers["x-request-id"] || uuidv4();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);

  const start = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - start;
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "http";

    logger[level]?.(`${req.method} ${req.originalUrl}`, {
      requestId,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.get("user-agent")?.substring(0, 100),
      userId: req.user?.id,
    }) || logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });

  next();
};

module.exports = requestLogger;
