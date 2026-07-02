/**
 * routes/index.js — Root API router
 * Mounts all sub-routers under /api
 */

const express = require("express");
const rateLimit = require("express-rate-limit");

const authRoutes = require("./auth");
const routeRoutes = require("./routes");
const ticketRoutes = require("./tickets");
const passRoutes = require("./passes");
const paymentRoutes = require("./payments");
const adminRoutes = require("./admin");

const router = express.Router();

// ─── Strict rate limit for auth endpoints ────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || "5"),
  message: { success: false, error: "Too many attempts. Try again in 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use("/auth", authLimiter, authRoutes);
router.use("/routes", routeRoutes);
router.use("/tickets", ticketRoutes);
router.use("/passes", passRoutes);
router.use("/payments", paymentRoutes);
router.use("/admin", adminRoutes);

module.exports = router;
