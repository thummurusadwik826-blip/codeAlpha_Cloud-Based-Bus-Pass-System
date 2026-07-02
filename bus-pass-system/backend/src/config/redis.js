/**
 * redis.js — Redis client configuration
 *
 * Responsibilities:
 *  - Redis connection with retry strategy
 *  - Cache helpers: get, set, del, setex
 *  - Token blacklist management
 *  - Health check
 */

const { createClient } = require("redis");
const logger = require("../utils/logger");

// ─── Cache TTL Constants ──────────────────────────────────────────────────────

const TTL = {
  ROUTES: 300,           // 5 minutes — route list changes infrequently
  SEAT_AVAILABILITY: 30, // 30 seconds — seats change rapidly
  USER_PROFILE: 600,     // 10 minutes
  TICKET: 3600,          // 1 hour
  PASS: 3600,            // 1 hour
  TOKEN_BLACKLIST: 900,  // 15 minutes (matches JWT access token lifetime)
  REFRESH_TOKEN: 604800, // 7 days (matches refresh token lifetime)
};

// ─── Client Setup ─────────────────────────────────────────────────────────────

const redisClient = createClient({
  url: process.env.REDIS_URL || `redis://:${process.env.REDIS_PASSWORD}@${process.env.REDIS_HOST || "localhost"}:${process.env.REDIS_PORT || "6379"}`,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 10) {
        logger.error("Redis max reconnection attempts reached");
        return new Error("Redis max reconnects");
      }
      const delay = Math.min(retries * 200, 3000); // max 3s delay
      logger.warn(`Redis reconnecting in ${delay}ms (attempt ${retries})`);
      return delay;
    },
    connectTimeout: 5000,
  },
});

redisClient.on("connect", () => logger.info("✅ Redis connected"));
redisClient.on("ready", () => logger.debug("Redis client ready"));
redisClient.on("error", (err) => logger.error("Redis error:", err.message));
redisClient.on("end", () => logger.warn("Redis connection closed"));
redisClient.on("reconnecting", () => logger.info("Redis reconnecting..."));

// Connect immediately
(async () => {
  try {
    await redisClient.connect();
  } catch (err) {
    logger.error("Redis initial connection failed:", err.message);
    // Non-fatal in development — app can run without cache
    if (process.env.NODE_ENV === "production") {
      process.exit(1);
    }
  }
})();

// ─── Cache Helpers ────────────────────────────────────────────────────────────

/**
 * Get a cached value. Returns parsed JSON or null if missing/error.
 */
const cacheGet = async (key) => {
  try {
    const value = await redisClient.get(key);
    return value ? JSON.parse(value) : null;
  } catch (err) {
    logger.warn(`Cache GET failed for key "${key}":`, err.message);
    return null; // fail open — fall through to DB
  }
};

/**
 * Set a cache value with optional TTL in seconds.
 */
const cacheSet = async (key, value, ttlSeconds = 300) => {
  try {
    await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
  } catch (err) {
    logger.warn(`Cache SET failed for key "${key}":`, err.message);
    // Non-fatal — just skip caching
  }
};

/**
 * Delete one or more cache keys.
 */
const cacheDel = async (...keys) => {
  try {
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
  } catch (err) {
    logger.warn(`Cache DEL failed for keys [${keys.join(", ")}]:`, err.message);
  }
};

/**
 * Blacklist a JWT token until it expires.
 * @param {string} jti    - JWT ID (unique per token)
 * @param {number} ttl    - Seconds until the token naturally expires
 */
const blacklistToken = async (jti, ttl = TTL.TOKEN_BLACKLIST) => {
  await cacheSet(`blacklist:${jti}`, true, ttl);
};

/**
 * Check if a JWT ID is blacklisted (i.e., token was logged out).
 */
const isTokenBlacklisted = async (jti) => {
  const value = await cacheGet(`blacklist:${jti}`);
  return value === true;
};

// ─── Health Check ─────────────────────────────────────────────────────────────

const checkRedisHealth = async () => {
  try {
    await redisClient.ping();
    return true;
  } catch {
    return false;
  }
};

module.exports = {
  redisClient,
  cacheGet,
  cacheSet,
  cacheDel,
  blacklistToken,
  isTokenBlacklisted,
  checkRedisHealth,
  TTL,
};
