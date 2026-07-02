/**
 * admin.js — Admin-only routes
 */

const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");
const User = require("../models/User");
const { query } = require("../config/database");
const Pass = require("../models/Pass");

const router = express.Router();

// All admin routes require admin role
router.use(authenticate, authorize("admin"));

// Dashboard stats
router.get("/stats", asyncHandler(async (req, res) => {
  const [users, tickets, passes, revenue] = await Promise.all([
    query("SELECT COUNT(*) AS total FROM users"),
    query("SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'CONFIRMED') AS confirmed FROM tickets"),
    query("SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active FROM passes"),
    query("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'SUCCEEDED'"),
  ]);

  res.json({
    success: true,
    data: {
      users: users.rows[0],
      tickets: tickets.rows[0],
      passes: passes.rows[0],
      revenue: revenue.rows[0],
    },
  });
}));

// List users
router.get("/users", asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, role } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const users = await User.list({ limit: parseInt(limit), offset, role });
  res.json({ success: true, data: users });
}));

// Deactivate user
router.patch("/users/:id/deactivate", asyncHandler(async (req, res) => {
  await User.deactivate(req.params.id);
  res.json({ success: true, message: "User deactivated." });
}));

// Expire old passes (can also be done via cron)
router.post("/passes/expire", asyncHandler(async (req, res) => {
  const count = await Pass.expireOldPasses();
  res.json({ success: true, message: `${count} passes expired.` });
}));

// Audit log
router.get("/audit", asyncHandler(async (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const result = await query(
    `SELECT al.*, u.email AS user_email
     FROM audit_log al
     LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.created_at DESC
     LIMIT $1 OFFSET $2`,
    [parseInt(limit), offset]
  );
  res.json({ success: true, data: result.rows });
}));

module.exports = router;
