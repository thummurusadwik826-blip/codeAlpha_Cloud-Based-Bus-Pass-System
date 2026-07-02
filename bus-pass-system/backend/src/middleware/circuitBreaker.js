/**
 * circuitBreaker.js — Opossum circuit breaker wrappers
 *
 * Prevents cascading failures when external services (Stripe, DB) are slow/down.
 *
 * States:
 *  CLOSED  — normal operation, calls go through
 *  OPEN    — too many failures, fast-fail immediately with fallback
 *  HALF-OPEN — testing if service recovered
 */

const CircuitBreaker = require("opossum");
const logger = require("../utils/logger");

// ─── Default Options ──────────────────────────────────────────────────────────

const defaultOptions = {
  timeout: 10000,          // 10s — consider call failed if it takes longer
  errorThresholdPercentage: 50, // open circuit if >50% fail within rolling window
  resetTimeout: 30000,     // 30s — half-open after circuit opens
  volumeThreshold: 5,      // don't trip circuit until 5 calls have been made
  rollingCountTimeout: 10000, // 10s rolling window for stats
};

// ─── Circuit Breaker Factory ──────────────────────────────────────────────────

/**
 * Create a circuit breaker around an async function.
 *
 * @param {Function} fn        - async function to wrap
 * @param {object}   options   - Opossum options override
 * @param {string}   name      - Human-readable name for logging
 * @param {Function} fallback  - Optional fallback function called when circuit is open
 */
const createBreaker = (fn, options = {}, name = "unknown", fallback = null) => {
  const breaker = new CircuitBreaker(fn, { ...defaultOptions, ...options });

  // Fallback response when circuit is open
  if (fallback) {
    breaker.fallback(fallback);
  }

  // Logging
  breaker.on("open", () =>
    logger.warn(`Circuit breaker OPEN: ${name}`)
  );
  breaker.on("halfOpen", () =>
    logger.info(`Circuit breaker HALF-OPEN: ${name}`)
  );
  breaker.on("close", () =>
    logger.info(`Circuit breaker CLOSED (recovered): ${name}`)
  );
  breaker.on("fallback", (result) =>
    logger.warn(`Circuit breaker fallback triggered: ${name}`, { result })
  );
  breaker.on("timeout", () =>
    logger.warn(`Circuit breaker timeout: ${name}`)
  );
  breaker.on("reject", () =>
    logger.warn(`Circuit breaker rejected call (OPEN): ${name}`)
  );

  return breaker;
};

// ─── Pre-built Breakers ───────────────────────────────────────────────────────

// Stripe payment breaker — fail fast if Stripe is down
const stripeBreaker = (stripeFn) =>
  createBreaker(
    stripeFn,
    { timeout: 15000, errorThresholdPercentage: 40 },
    "Stripe",
    () => ({ error: "Payment service temporarily unavailable. Please try again shortly." })
  );

// Database query breaker — rare, but protects against DB overload
const databaseBreaker = (dbFn) =>
  createBreaker(
    dbFn,
    { timeout: 8000, errorThresholdPercentage: 60 },
    "Database",
    () => { throw new Error("Database service temporarily unavailable"); }
  );

module.exports = { createBreaker, stripeBreaker, databaseBreaker };
