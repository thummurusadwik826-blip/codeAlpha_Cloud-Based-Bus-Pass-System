/**
 * passController.js — Bus pass purchase, management, and validation
 */

const Pass = require("../models/Pass");
const Route = require("../models/Route");
const { calculatePassPrice, calculatePassExpiry } = require("../utils/pricing");
const { generatePassQRData, generateQRImage, verifyQRCode } = require("../utils/qrcode");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

const purchasePass = asyncHandler(async (req, res) => {
  const { passType, routeId, validFrom, discountCode, paymentIntentId } = req.body;
  const userId = req.user.id;

  const route = await Route.getById(routeId);
  if (!route) {
    return res.status(404).json({ success: false, error: "Route not found." });
  }

  // SERVER-SIDE price calculation
  const { total: price, breakdown, validDays } = calculatePassPrice(passType, route, discountCode);
  const validFromDate = new Date(validFrom);
  const validUntil = calculatePassExpiry(validFromDate, passType);

  const qrData = "temp";
  const pass = await Pass.create({
    userId, routeId, passType, validFrom: validFromDate, validUntil, price,
    qrCodeData: qrData, paymentIntentId: paymentIntentId || null,
  });

  // Update with real QR
  const finalQRData = generatePassQRData(pass.id, userId);
  const { query } = require("../config/database");
  await query(`UPDATE passes SET qr_code_data = $1 WHERE id = $2`, [finalQRData, pass.id]);
  pass.qr_code_data = finalQRData;

  logger.info("Pass purchased", { passId: pass.id, userId, passType, price });

  res.status(201).json({
    success: true,
    message: "Pass created. Complete payment to activate.",
    data: { passId: pass.id, passType, validFrom: validFromDate, validUntil, pricing: breakdown },
  });
});

const getMyPasses = asyncHandler(async (req, res) => {
  const { activeOnly } = req.query;
  const passes = await Pass.findByUserId(req.user.id, { activeOnly: activeOnly === "true" });
  res.json({ success: true, data: passes });
});

const getPassById = asyncHandler(async (req, res) => {
  const pass = await Pass.findById(req.params.id, req.user.id);
  if (!pass) return res.status(404).json({ success: false, error: "Pass not found." });

  let qrImage = null;
  if (pass.status === "ACTIVE" && pass.qr_code_data) {
    qrImage = await generateQRImage(pass.qr_code_data);
  }

  res.json({ success: true, data: { ...pass, qr_code_data: undefined, qrImage } });
});

const cancelPass = asyncHandler(async (req, res) => {
  const cancelled = await Pass.cancel(req.params.id, req.user.id);
  if (!cancelled) {
    return res.status(404).json({ success: false, error: "Pass not found or cannot be cancelled." });
  }
  res.json({ success: true, message: "Pass cancelled." });
});

const validatePass = asyncHandler(async (req, res) => {
  const { qrData } = req.body;

  const verification = await verifyQRCode(qrData);
  if (!verification.valid) {
    return res.status(400).json({ success: false, error: verification.error, valid: false });
  }

  const { id: passId, userId } = verification.data;
  const pass = await Pass.findById(passId);

  if (!pass) return res.status(404).json({ success: false, error: "Pass not found.", valid: false });

  if (pass.user_id !== userId) {
    return res.status(400).json({ success: false, error: "Pass owner mismatch.", valid: false });
  }

  if (pass.status !== "ACTIVE") {
    return res.status(400).json({
      success: false, error: `Pass is not active. Status: ${pass.status}`, valid: false,
    });
  }

  const now = new Date();
  if (new Date(pass.valid_until) < now || new Date(pass.valid_from) > now) {
    return res.status(400).json({
      success: false, error: "Pass is outside its valid date range.", valid: false,
    });
  }

  res.json({
    success: true, valid: true,
    message: "Pass is valid. Passenger may board.",
    data: {
      passengerName: pass.passenger_name,
      routeName: pass.route_name,
      passType: pass.pass_type,
      validUntil: pass.valid_until,
    },
  });
});

module.exports = { purchasePass, getMyPasses, getPassById, cancelPass, validatePass };
