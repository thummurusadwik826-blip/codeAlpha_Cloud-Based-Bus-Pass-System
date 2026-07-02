/**
 * errorHandler.js — Centralised error handling middleware
 */

const logger = require("../utils/logger");

/**
 * 404 handler — called when no route matched
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

/**
 * Global error handler — last middleware in the chain
 */
const errorHandler = (err, req, res, next) => { // eslint-disable-line no-unused-vars
  // Log full error details internally
  logger.error("Unhandled error:", {
    message: err.message,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
    method: req.method,
    url: req.originalUrl,
    userId: req.user?.id,
  });

  // Handle specific known error types
  if (err.name === "ValidationError") {
    return res.status(422).json({ success: false, error: err.message });
  }

  if (err.code === "23505") {
    // PostgreSQL unique constraint violation
    return res.status(409).json({ success: false, error: "A record with this value already exists." });
  }

  if (err.code === "23503") {
    // PostgreSQL foreign key violation
    return res.status(400).json({ success: false, error: "Referenced record does not exist." });
  }

  if (err.message === "CORS blocked for origin") {
    return res.status(403).json({ success: false, error: "CORS policy blocked this request." });
  }

  // Generic 500 — never expose internal error details to client in production
  const statusCode = err.statusCode || err.status || 500;
  const message =
    process.env.NODE_ENV === "production" && statusCode === 500
      ? "An internal server error occurred. Please try again later."
      : err.message;

  res.status(statusCode).json({ success: false, error: message });
};

/**
 * Async wrapper — eliminates try/catch boilerplate in controllers.
 * Usage: router.get('/path', asyncHandler(async (req, res) => { ... }))
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { notFoundHandler, errorHandler, asyncHandler };
