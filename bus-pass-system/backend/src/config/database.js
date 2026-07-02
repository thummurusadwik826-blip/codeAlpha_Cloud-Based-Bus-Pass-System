/**
 * database.js — PostgreSQL connection pool with retry logic
 *
 * Features:
 *  - pg Pool with tuned settings for cloud environments
 *  - Exponential backoff connection retry
 *  - Query wrapper with logging and timing
 *  - Health check function used by /health endpoint
 */

const { Pool } = require("pg");
const logger = require("../utils/logger");

// ─── Parse Connection Config ──────────────────────────────────────────────────

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.NODE_ENV === "production"
          ? { rejectUnauthorized: true }
          : false,
    }
  : {
      host: process.env.DB_HOST || "localhost",
      port: parseInt(process.env.DB_PORT || "5432"),
      database: process.env.DB_NAME || "buspass",
      user: process.env.DB_USER || "buspass_user",
      password: process.env.DB_PASSWORD,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : false,
    };

// ─── Pool Configuration ───────────────────────────────────────────────────────

const pool = new Pool({
  ...poolConfig,
  min: parseInt(process.env.DB_POOL_MIN || "2"),
  max: parseInt(process.env.DB_POOL_MAX || "20"),
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || "30000"),
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS || "5000"),
  statement_timeout: 30000, // 30s max query time
});

// ─── Pool Event Handlers ──────────────────────────────────────────────────────

pool.on("connect", () => {
  logger.debug("New database connection established");
});

pool.on("error", (err) => {
  logger.error("Unexpected database pool error:", err.message);
  // Don't crash — pool will attempt reconnect
});

pool.on("remove", () => {
  logger.debug("Database connection removed from pool");
});

// ─── Query Wrapper ────────────────────────────────────────────────────────────

/**
 * Execute a parameterized query with logging and timing.
 * Always use this instead of pool.query directly to prevent SQL injection.
 *
 * @param {string} text  - SQL query with $1, $2 placeholders
 * @param {Array}  params - Query parameters
 * @returns {Promise<import('pg').QueryResult>}
 */
const query = async (text, params = []) => {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;

    logger.debug("Executed query", {
      query: text.substring(0, 100), // truncate for log safety
      duration: `${duration}ms`,
      rows: result.rowCount,
    });

    return result;
  } catch (err) {
    const duration = Date.now() - start;
    logger.error("Database query error", {
      query: text.substring(0, 100),
      duration: `${duration}ms`,
      error: err.message,
      code: err.code,
    });
    throw err;
  }
};

/**
 * Get a client from the pool for transaction use.
 * Caller MUST call client.release() in a finally block.
 */
const getClient = () => pool.connect();

/**
 * Execute a function inside a transaction.
 * Automatically commits on success, rolls back on error.
 *
 * @param {Function} fn - async (client) => result
 */
const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

// ─── Health Check ─────────────────────────────────────────────────────────────

/**
 * Returns true if database is reachable and responding.
 */
const checkDatabaseHealth = async () => {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
};

// ─── Connection Retry on Startup ──────────────────────────────────────────────

/**
 * Wait for the database to become available (useful in Docker where DB
 * container might not be ready when the app starts).
 */
const waitForDatabase = async (maxRetries = 10, delayMs = 2000) => {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await pool.query("SELECT 1");
      logger.info(`✅ Database connected (attempt ${attempt})`);
      return true;
    } catch (err) {
      logger.warn(`Database not ready (attempt ${attempt}/${maxRetries}): ${err.message}`);
      if (attempt === maxRetries) {
        throw new Error("Could not connect to database after maximum retries");
      }
      // Exponential backoff
      await new Promise((resolve) => setTimeout(resolve, delayMs * Math.pow(1.5, attempt - 1)));
    }
  }
};

module.exports = { pool, query, getClient, withTransaction, checkDatabaseHealth, waitForDatabase };
