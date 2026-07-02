/**
 * User.js — User data access layer
 * All DB interactions go through parameterized queries.
 */

const bcrypt = require("bcryptjs");
const { query } = require("../config/database");
const logger = require("../utils/logger");

const SALT_ROUNDS = 12;

const User = {
  /**
   * Create a new user. Password is hashed before storage.
   */
  async create({ fullName, email, password, phone, role = "passenger" }) {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await query(
      `INSERT INTO users (full_name, email, password_hash, phone, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, phone, role, created_at`,
      [fullName, email, passwordHash, phone || null, role]
    );
    return result.rows[0];
  },

  /**
   * Find user by email (for login).
   * Returns full row including password_hash for comparison.
   */
  async findByEmail(email) {
    const result = await query(
      `SELECT id, full_name, email, password_hash, phone, role, is_active, created_at
       FROM users WHERE email = $1`,
      [email.toLowerCase()]
    );
    return result.rows[0] || null;
  },

  /**
   * Find user by ID (for profile / token validation).
   * Does NOT return password_hash.
   */
  async findById(id) {
    const result = await query(
      `SELECT id, full_name, email, phone, role, is_active, created_at, updated_at
       FROM users WHERE id = $1`,
      [id]
    );
    return result.rows[0] || null;
  },

  /**
   * Update user profile fields.
   */
  async update(id, { fullName, phone }) {
    const fields = [];
    const values = [];
    let idx = 1;

    if (fullName !== undefined) {
      fields.push(`full_name = $${idx++}`);
      values.push(fullName);
    }
    if (phone !== undefined) {
      fields.push(`phone = $${idx++}`);
      values.push(phone);
    }

    if (fields.length === 0) return User.findById(id);

    fields.push(`updated_at = NOW()`);
    values.push(id);

    const result = await query(
      `UPDATE users SET ${fields.join(", ")}
       WHERE id = $${idx}
       RETURNING id, full_name, email, phone, role, updated_at`,
      values
    );
    return result.rows[0] || null;
  },

  /**
   * Update password hash.
   */
  async updatePassword(id, newPassword) {
    const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [hash, id]
    );
  },

  /**
   * Compare a plain text password to a stored hash.
   */
  async verifyPassword(plainPassword, hash) {
    return bcrypt.compare(plainPassword, hash);
  },

  /**
   * Soft-deactivate a user account.
   */
  async deactivate(id) {
    await query(
      `UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1`,
      [id]
    );
  },

  /**
   * List all users (admin only).
   */
  async list({ limit = 20, offset = 0, role } = {}) {
    const conditions = ["1=1"];
    const values = [];
    let idx = 1;

    if (role) {
      conditions.push(`role = $${idx++}`);
      values.push(role);
    }

    values.push(limit, offset);
    const result = await query(
      `SELECT id, full_name, email, phone, role, is_active, created_at
       FROM users
       WHERE ${conditions.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT $${idx++} OFFSET $${idx}`,
      values
    );
    return result.rows;
  },
};

module.exports = User;
