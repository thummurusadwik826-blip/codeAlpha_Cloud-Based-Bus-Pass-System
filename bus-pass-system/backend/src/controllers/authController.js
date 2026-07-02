/**
 * authController.js — Authentication: register, login, logout, refresh, profile
 */

const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const rateLimit = require("express-rate-limit");
const User = require("../models/User");
const { blacklistToken, cacheSet, cacheGet, TTL } = require("../config/redis");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev_access_secret";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev_refresh_secret";
const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || "15m";
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES || "7d";

// ─── Auth Rate Limiter (stricter than global) ──────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || "5"),
  message: { success: false, error: "Too many authentication attempts. Try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Token Generation ─────────────────────────────────────────────────────────

const generateTokens = (user) => {
  const jti = uuidv4(); // unique token ID for blacklisting

  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, jti },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRES }
  );

  const refreshToken = jwt.sign(
    { sub: user.id, jti: uuidv4() },
    REFRESH_SECRET,
    { expiresIn: REFRESH_EXPIRES }
  );

  return { accessToken, refreshToken, jti };
};

// ─── Controllers ─────────────────────────────────────────────────────────────

const register = asyncHandler(async (req, res) => {
  const { fullName, email, password, phone } = req.body;

  // Check duplicate email
  const existing = await User.findByEmail(email);
  if (existing) {
    return res.status(409).json({
      success: false,
      error: "An account with this email already exists.",
    });
  }

  const user = await User.create({ fullName, email, password, phone });
  const { accessToken, refreshToken } = generateTokens(user);

  // Store refresh token in Redis (so we can invalidate all sessions)
  await cacheSet(`refresh:${user.id}`, refreshToken, 7 * 24 * 60 * 60);

  logger.info("New user registered", { userId: user.id, email: user.email });

  res.status(201).json({
    success: true,
    message: "Account created successfully.",
    data: {
      user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
      accessToken,
      refreshToken,
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findByEmail(email);
  if (!user) {
    // Generic message — don't reveal whether email exists
    return res.status(401).json({ success: false, error: "Invalid email or password." });
  }

  if (!user.is_active) {
    return res.status(403).json({ success: false, error: "Account has been deactivated." });
  }

  const passwordMatch = await User.verifyPassword(password, user.password_hash);
  if (!passwordMatch) {
    logger.warn("Failed login attempt", { email, ip: req.ip });
    return res.status(401).json({ success: false, error: "Invalid email or password." });
  }

  const { accessToken, refreshToken } = generateTokens(user);
  await cacheSet(`refresh:${user.id}`, refreshToken, 7 * 24 * 60 * 60);

  logger.info("User logged in", { userId: user.id });

  res.json({
    success: true,
    data: {
      user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
      accessToken,
      refreshToken,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  const { jti, id } = req.user;

  // Blacklist the current access token
  await blacklistToken(jti, 15 * 60); // 15 min = access token lifetime

  // Remove refresh token from Redis
  await cacheSet(`refresh:${id}`, null, 1);

  logger.info("User logged out", { userId: id });

  res.json({ success: true, message: "Logged out successfully." });
});

const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken: token } = req.body;

  let decoded;
  try {
    decoded = jwt.verify(token, REFRESH_SECRET);
  } catch {
    return res.status(401).json({ success: false, error: "Invalid or expired refresh token." });
  }

  // Verify it matches what we stored in Redis
  const storedToken = await cacheGet(`refresh:${decoded.sub}`);
  if (storedToken !== token) {
    return res.status(401).json({ success: false, error: "Refresh token has been invalidated." });
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.is_active) {
    return res.status(401).json({ success: false, error: "User account not found or deactivated." });
  }

  const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);
  await cacheSet(`refresh:${user.id}`, newRefreshToken, 7 * 24 * 60 * 60);

  res.json({
    success: true,
    data: { accessToken, refreshToken: newRefreshToken },
  });
});

const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, error: "User not found." });
  }

  res.json({
    success: true,
    data: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      createdAt: user.created_at,
    },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { fullName, phone } = req.body;
  const updated = await User.update(req.user.id, { fullName, phone });

  res.json({
    success: true,
    message: "Profile updated.",
    data: { fullName: updated.full_name, email: updated.email, phone: updated.phone },
  });
});

module.exports = { authLimiter, register, login, logout, refreshToken, getProfile, updateProfile };
