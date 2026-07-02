/**
 * Ticket.js — Ticket data access layer
 *
 * Ticket statuses:
 *  PENDING   — created, payment not yet confirmed
 *  CONFIRMED — payment succeeded
 *  USED      — scanned by driver
 *  CANCELLED — cancelled by user or system
 *  EXPIRED   — journey date passed without use
 */

const { v4: uuidv4 } = require("uuid");
const { query } = require("../config/database");

const TICKET_STATUSES = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  USED: "USED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
};

const Ticket = {
  STATUSES: TICKET_STATUSES,

  /**
   * Create a new ticket record.
   * ticketId is a UUID — generated here so the caller has it before DB insert.
   */
  async create({ userId, routeId, scheduleId, journeyDate, seatCount, totalPrice, qrCodeData, paymentIntentId }) {
    const ticketId = uuidv4();
    const result = await query(
      `INSERT INTO tickets
         (id, user_id, route_id, schedule_id, journey_date, seat_count, total_price, status, qr_code_data, payment_intent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [ticketId, userId, routeId, scheduleId, journeyDate, seatCount, totalPrice, TICKET_STATUSES.PENDING, qrCodeData, paymentIntentId || null]
    );
    return result.rows[0];
  },

  /**
   * Get all tickets for a user with route info. Paginated.
   */
  async findByUserId(userId, { limit = 20, offset = 0, status } = {}) {
    const conditions = ["t.user_id = $1"];
    const values = [userId];
    let idx = 2;

    if (status) {
      conditions.push(`t.status = $${idx++}`);
      values.push(status);
    }

    values.push(limit, offset);
    const result = await query(
      `SELECT t.*, 
        r.name AS route_name, r.origin, r.destination,
        rs.departure_time, rs.arrival_time
       FROM tickets t
       JOIN routes r ON r.id = t.route_id
       JOIN route_schedules rs ON rs.id = t.schedule_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY t.created_at DESC
       LIMIT $${idx++} OFFSET $${idx}`,
      values
    );
    return result.rows;
  },

  /**
   * Get a single ticket by ID. Verifies ownership unless admin.
   */
  async findById(id, userId = null) {
    const conditions = ["t.id = $1"];
    const values = [id];

    if (userId) {
      conditions.push("t.user_id = $2");
      values.push(userId);
    }

    const result = await query(
      `SELECT t.*,
        r.name AS route_name, r.origin, r.destination, r.base_fare,
        rs.departure_time, rs.arrival_time,
        u.full_name AS passenger_name, u.email AS passenger_email
       FROM tickets t
       JOIN routes r ON r.id = t.route_id
       JOIN route_schedules rs ON rs.id = t.schedule_id
       JOIN users u ON u.id = t.user_id
       WHERE ${conditions.join(" AND ")}`,
      values
    );
    return result.rows[0] || null;
  },

  /**
   * Update ticket status.
   */
  async updateStatus(id, status, extra = {}) {
    const fields = [`status = $2`, `updated_at = NOW()`];
    const values = [id, status];
    let idx = 3;

    if (extra.usedAt) {
      fields.push(`used_at = $${idx++}`);
      values.push(extra.usedAt);
    }
    if (extra.cancelledAt) {
      fields.push(`cancelled_at = $${idx++}`);
      values.push(extra.cancelledAt);
    }

    const result = await query(
      `UPDATE tickets SET ${fields.join(", ")} WHERE id = $1 RETURNING *`,
      values
    );
    return result.rows[0] || null;
  },

  /**
   * Confirm ticket after successful payment.
   */
  async confirm(id, paymentId) {
    const result = await query(
      `UPDATE tickets 
       SET status = $2, payment_id = $3, updated_at = NOW()
       WHERE id = $1 AND status = $4
       RETURNING *`,
      [id, TICKET_STATUSES.CONFIRMED, paymentId, TICKET_STATUSES.PENDING]
    );
    return result.rows[0] || null;
  },

  /**
   * Cancel a ticket (only PENDING or CONFIRMED tickets can be cancelled).
   */
  async cancel(id, userId) {
    const result = await query(
      `UPDATE tickets
       SET status = $3, cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status IN ('PENDING', 'CONFIRMED')
       RETURNING *`,
      [id, userId, TICKET_STATUSES.CANCELLED]
    );
    return result.rows[0] || null;
  },

  /**
   * Mark a ticket as USED (called by driver validation).
   */
  async markUsed(id) {
    const result = await query(
      `UPDATE tickets
       SET status = $2, used_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status = $3
       RETURNING *`,
      [id, TICKET_STATUSES.USED, TICKET_STATUSES.CONFIRMED]
    );
    return result.rows[0] || null;
  },

  /**
   * Count tickets for a user (for stats).
   */
  async countByUser(userId) {
    const result = await query(
      `SELECT 
        COUNT(*) FILTER (WHERE status = 'CONFIRMED') AS confirmed,
        COUNT(*) FILTER (WHERE status = 'USED') AS used,
        COUNT(*) FILTER (WHERE status = 'CANCELLED') AS cancelled
       FROM tickets WHERE user_id = $1`,
      [userId]
    );
    return result.rows[0];
  },
};

module.exports = Ticket;
