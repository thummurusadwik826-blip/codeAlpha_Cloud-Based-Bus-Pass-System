/**
 * Pass.js — Bus pass data access layer
 *
 * Pass types: DAILY, WEEKLY, MONTHLY
 * Pass statuses: PENDING, ACTIVE, EXPIRED, CANCELLED
 */

const { v4: uuidv4 } = require("uuid");
const { query } = require("../config/database");

const PASS_STATUSES = { PENDING: "PENDING", ACTIVE: "ACTIVE", EXPIRED: "EXPIRED", CANCELLED: "CANCELLED" };

const Pass = {
  STATUSES: PASS_STATUSES,

  async create({ userId, routeId, passType, validFrom, validUntil, price, qrCodeData, paymentIntentId }) {
    const passId = uuidv4();
    const result = await query(
      `INSERT INTO passes
         (id, user_id, route_id, pass_type, valid_from, valid_until, price, status, qr_code_data, payment_intent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [passId, userId, routeId, passType, validFrom, validUntil, price, PASS_STATUSES.PENDING, qrCodeData, paymentIntentId || null]
    );
    return result.rows[0];
  },

  async findByUserId(userId, { activeOnly = false } = {}) {
    const conditions = ["p.user_id = $1"];
    if (activeOnly) conditions.push("p.status = 'ACTIVE' AND p.valid_until >= NOW()");

    const result = await query(
      `SELECT p.*, r.name AS route_name, r.origin, r.destination
       FROM passes p
       JOIN routes r ON r.id = p.route_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY p.created_at DESC`,
      [userId]
    );
    return result.rows;
  },

  async findById(id, userId = null) {
    const conditions = ["p.id = $1"];
    const values = [id];
    if (userId) { conditions.push("p.user_id = $2"); values.push(userId); }

    const result = await query(
      `SELECT p.*, r.name AS route_name, r.origin, r.destination,
        u.full_name AS passenger_name, u.email AS passenger_email
       FROM passes p
       JOIN routes r ON r.id = p.route_id
       JOIN users u ON u.id = p.user_id
       WHERE ${conditions.join(" AND ")}`,
      values
    );
    return result.rows[0] || null;
  },

  async confirm(id, paymentId) {
    const result = await query(
      `UPDATE passes
       SET status = $2, payment_id = $3, updated_at = NOW()
       WHERE id = $1 AND status = $4
       RETURNING *`,
      [id, PASS_STATUSES.ACTIVE, paymentId, PASS_STATUSES.PENDING]
    );
    return result.rows[0] || null;
  },

  async cancel(id, userId) {
    const result = await query(
      `UPDATE passes
       SET status = $3, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('PENDING', 'ACTIVE')
       RETURNING *`,
      [id, userId, PASS_STATUSES.CANCELLED]
    );
    return result.rows[0] || null;
  },

  /**
   * Check if a pass is valid right now for a given route.
   */
  async isValidForRoute(passId, routeId) {
    const result = await query(
      `SELECT id FROM passes
       WHERE id = $1 AND route_id = $2
         AND status = 'ACTIVE'
         AND valid_from <= NOW()
         AND valid_until >= NOW()`,
      [passId, routeId]
    );
    return result.rowCount > 0;
  },

  /**
   * Expire all passes whose valid_until has passed (run as a cron job).
   */
  async expireOldPasses() {
    const result = await query(
      `UPDATE passes SET status = 'EXPIRED', updated_at = NOW()
       WHERE status = 'ACTIVE' AND valid_until < NOW()
       RETURNING id`,
      []
    );
    return result.rowCount;
  },
};

module.exports = Pass;
