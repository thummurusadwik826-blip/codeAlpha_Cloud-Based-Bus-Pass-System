/**
 * qrcode.js — Cryptographically signed QR code utilities
 *
 * Security model:
 *  - QR payload contains: type, id, userId, issuedAt, jti (unique nonce)
 *  - Payload is HMAC-SHA256 signed with QR_HMAC_SECRET
 *  - Signature is included in the QR data — tampering invalidates it
 *  - Single-use enforcement: QR jti is stored in Redis after first scan
 *
 * This prevents:
 *  - Ticket forgery (cannot create valid signatures without the secret)
 *  - Ticket duplication / sharing (single-use jti)
 *  - Ticket theft (bound to userId — driver validates against booking)
 */

const crypto = require("crypto");
const QRCode = require("qrcode");
const { v4: uuidv4 } = require("uuid");
const { cacheGet, cacheSet } = require("../config/redis");
const logger = require("./logger");

const QR_SECRET = process.env.QR_HMAC_SECRET || "default_dev_secret_change_in_prod";

// ─── HMAC Signing ─────────────────────────────────────────────────────────────

/**
 * Sign a payload object using HMAC-SHA256.
 * Returns the signature hex string.
 */
const sign = (payload) => {
  const data = JSON.stringify(payload, Object.keys(payload).sort());
  return crypto.createHmac("sha256", QR_SECRET).update(data).digest("hex");
};

/**
 * Verify a signature against a payload.
 * Uses timing-safe comparison to prevent timing attacks.
 */
const verify = (payload, signature) => {
  const expected = sign(payload);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(signature, "hex")
    );
  } catch {
    return false;
  }
};

// ─── QR Code Generation ───────────────────────────────────────────────────────

/**
 * Generate a signed QR code data string for a ticket.
 * @returns {string} JSON string (embedded in QR image)
 */
const generateTicketQRData = (ticketId, userId) => {
  const payload = {
    type: "TICKET",
    id: ticketId,
    userId,
    issuedAt: Date.now(),
    jti: uuidv4(), // unique nonce — prevents replay
  };
  const sig = sign(payload);
  return JSON.stringify({ ...payload, sig });
};

/**
 * Generate a signed QR code data string for a pass.
 */
const generatePassQRData = (passId, userId) => {
  const payload = {
    type: "PASS",
    id: passId,
    userId,
    issuedAt: Date.now(),
    jti: uuidv4(),
  };
  const sig = sign(payload);
  return JSON.stringify({ ...payload, sig });
};

/**
 * Generate a QR code as a base64-encoded PNG data URL.
 * @param {string} qrData - JSON string from generateTicketQRData or generatePassQRData
 * @returns {Promise<string>} data:image/png;base64,... string
 */
const generateQRImage = async (qrData) => {
  try {
    const dataUrl = await QRCode.toDataURL(qrData, {
      errorCorrectionLevel: "H", // highest error correction
      margin: 2,
      width: 300,
      color: {
        dark: "#1a1a2e",
        light: "#ffffff",
      },
    });
    return dataUrl;
  } catch (err) {
    logger.error("QR image generation failed:", err.message);
    throw new Error("Failed to generate QR code image");
  }
};

// ─── QR Code Verification ─────────────────────────────────────────────────────

/**
 * Verify a scanned QR code payload.
 *
 * Checks:
 *  1. Valid JSON
 *  2. HMAC signature valid
 *  3. Not expired (QR codes expire after 24h from issuance)
 *  4. Not already used (jti check in Redis)
 *
 * @param {string} qrString - Raw string scanned from QR code
 * @returns {{ valid: boolean, data?: object, error?: string }}
 */
const verifyQRCode = async (qrString) => {
  // 1. Parse
  let parsed;
  try {
    parsed = JSON.parse(qrString);
  } catch {
    return { valid: false, error: "Invalid QR code format" };
  }

  const { sig, ...payload } = parsed;

  // 2. Verify HMAC signature
  if (!sig || !verify(payload, sig)) {
    logger.warn("QR signature verification failed", { id: payload.id });
    return { valid: false, error: "QR code signature is invalid" };
  }

  // 3. Check expiry (24h from issue)
  const ageMs = Date.now() - payload.issuedAt;
  if (ageMs > 24 * 60 * 60 * 1000) {
    return { valid: false, error: "QR code has expired" };
  }

  // 4. Check single-use (jti replay prevention)
  const usedKey = `qr_used:${payload.jti}`;
  const alreadyUsed = await cacheGet(usedKey);
  if (alreadyUsed) {
    logger.warn("QR replay attempt detected", { jti: payload.jti, id: payload.id });
    return { valid: false, error: "QR code has already been used" };
  }

  // Mark as used (expire after 25h to cover edge cases)
  await cacheSet(usedKey, true, 25 * 60 * 60);

  return { valid: true, data: payload };
};

module.exports = {
  generateTicketQRData,
  generatePassQRData,
  generateQRImage,
  verifyQRCode,
};
