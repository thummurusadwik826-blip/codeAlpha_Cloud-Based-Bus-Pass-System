/**
 * auth.js — JWT authentication and role-based access control middleware
 */

const jwt = require("jsonwebtoken");
const { isTokenBlacklisted } = require("../config/redis");
const logger = require("../utils/logger");

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";

// ─── Authentication Middleware ────────────────────────────────────────────────

/**
 * authenticate — Verify JWT access token.
 * Attaches req.user = { id, email, role } on success.
 */
const authenticate = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      error: "Authentication required. Provide a Bearer token.",
    });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, ACCESS_SECRET);

    // Check if token has been blacklisted (logged out)
    const blacklisted = await isTokenBlacklisted(decoded.jti);
    if (blacklisted) {
      return res.status(401).json({
        success: false,
        error: "Token has been invalidated. Please log in again.",
      });
    }

    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      jti: decoded.jti,
    };

    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        error: "Token has expired. Please refresh your session.",
        code: "TOKEN_EXPIRED",
      });
    }
    if (err.name === "JsonWebTokenError") {
      return res.status(401).json({
        success: false,
        error: "Invalid token.",
      });
    }
    logger.error("Auth middleware error:", err.message);
    next(err);
  }
};

// ─── Role-Based Access Control ────────────────────────────────────────────────

/**
 * authorize(...roles) — Role guard middleware factory.
 * Must be used after authenticate.
 *
 * Usage: router.delete('/users/:id', authenticate, authorize('admin'), handler)
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: "Not authenticated" });
    }
    if (!roles.includes(req.user.role)) {
      logger.warn("Unauthorized role access attempt", {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: roles,
        path: req.path,
      });
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${roles.join(" or ")}.`,
      });
    }
    next();
  };
};

// ─── Optional Auth ─────────────────────────────────────────────────────────────

/**
 * optionalAuth — Sets req.user if token is valid, but doesn't block unauthenticated requests.
 * Useful for endpoints with different behavior for logged-in users.
 */
const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, ACCESS_SECRET);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      jti: decoded.jti,
    };
  } catch {
    // Silently ignore invalid tokens for optional auth
  }
  next();
};

module.exports = { authenticate, authorize, optionalAuth };
