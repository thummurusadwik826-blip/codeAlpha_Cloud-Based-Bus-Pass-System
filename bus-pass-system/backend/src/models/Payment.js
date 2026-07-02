/**
 * Payment.js — Payment record data access layer
 */

const { query } = require("../config/database");

const Payment = {
  async create({ userId, amount, currency = "gbp", stripePaymentIntentId, status, type, referenceId }) {
    const result = await query(
      `INSERT INTO payments (user_id, amount, currency, stripe_payment_intent_id, status, type, reference_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [userId, amount, currency, stripePaymentIntentId, status, type, referenceId]
    );
    return result.rows[0];
  },

  async findByIntentId(intentId) {
    const result = await query(
      `SELECT * FROM payments WHERE stripe_payment_intent_id = $1`,
      [intentId]
    );
    return result.rows[0] || null;
  },

  async updateStatus(intentId, status) {
    const result = await query(
      `UPDATE payments SET status = $2, updated_at = NOW()
       WHERE stripe_payment_intent_id = $1 RETURNING *`,
      [intentId, status]
    );
    return result.rows[0] || null;
  },

  async findByUserId(userId, { limit = 20, offset = 0 } = {}) {
    const result = await query(
      `SELECT p.*, 
        CASE WHEN p.type = 'TICKET' THEN t.id ELSE ps.id END AS booking_ref
       FROM payments p
       LEFT JOIN tickets t ON t.id::text = p.reference_id AND p.type = 'TICKET'
       LEFT JOIN passes ps ON ps.id::text = p.reference_id AND p.type = 'PASS'
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  },
};

module.exports = Payment;
