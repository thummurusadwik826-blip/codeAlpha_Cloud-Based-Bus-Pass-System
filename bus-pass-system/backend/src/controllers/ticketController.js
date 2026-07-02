/**
 * ticketController.js — Ticket booking, retrieval, cancellation, validation
 *
 * Security guarantees:
 *  - Price is always calculated server-side from route data
 *  - Seat decrement is atomic (inside DB transaction)
 *  - QR codes are HMAC-signed and single-use
 */

const Ticket = require("../models/Ticket");
const Route = require("../models/Route");
const Payment = require("../models/Payment");
const { withTransaction } = require("../config/database");
const { calculateTicketPrice } = require("../utils/pricing");
const { generateTicketQRData, generateQRImage, verifyQRCode } = require("../utils/qrcode");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

// ─── Book Ticket ──────────────────────────────────────────────────────────────

const bookTicket = asyncHandler(async (req, res) => {
  const { routeId, scheduleId, journeyDate, seatCount, discountCode, paymentIntentId } = req.body;
  const userId = req.user.id;

  // 1. Fetch route (validate it exists and is active)
  const route = await Route.getById(routeId);
  if (!route) {
    return res.status(404).json({ success: false, error: "Route not found." });
  }

  // 2. Validate schedule belongs to route
  const schedule = route.schedules?.find((s) => s.id === parseInt(scheduleId));
  if (!schedule) {
    return res.status(400).json({ success: false, error: "Schedule not found for this route." });
  }

  // 3. SERVER-SIDE price calculation — client price is never used
  const { total: totalPrice, breakdown } = calculateTicketPrice(
    route,
    new Date(journeyDate),
    seatCount,
    discountCode
  );

  // 4. Book atomically (seat reservation + ticket creation in one transaction)
  const ticket = await withTransaction(async (client) => {
    // Lock and decrement seats
    await Route.updateSeatCount(client, routeId, scheduleId, journeyDate, seatCount);

    // Generate signed QR data
    const qrData = generateTicketQRData("temp", userId);

    // Create ticket record
    const t = await client.query(
      `INSERT INTO tickets
         (id, user_id, route_id, schedule_id, journey_date, seat_count, total_price, status, qr_code_data, payment_intent_id)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [userId, routeId, scheduleId, journeyDate, seatCount, totalPrice, "PENDING", null, paymentIntentId || null]
    );

    const ticket = t.rows[0];

    // Generate final QR with real ticket ID
    const finalQRData = generateTicketQRData(ticket.id, userId);
    await client.query(
      `UPDATE tickets SET qr_code_data = $1 WHERE id = $2`,
      [finalQRData, ticket.id]
    );

    ticket.qr_code_data = finalQRData;
    return ticket;
  });

  logger.info("Ticket booked", { ticketId: ticket.id, userId, routeId, total: totalPrice });

  res.status(201).json({
    success: true,
    message: "Ticket booked successfully. Complete payment to confirm.",
    data: {
      ticketId: ticket.id,
      status: ticket.status,
      journeyDate: ticket.journey_date,
      seatCount: ticket.seat_count,
      pricing: breakdown,
    },
  });
});

// ─── Get My Tickets ───────────────────────────────────────────────────────────

const getMyTickets = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const tickets = await Ticket.findByUserId(req.user.id, {
    limit: parseInt(limit),
    offset,
    status,
  });

  res.json({ success: true, data: tickets, page: parseInt(page), limit: parseInt(limit) });
});

// ─── Get Single Ticket (with QR image) ───────────────────────────────────────

const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findById(req.params.id, req.user.id);
  if (!ticket) {
    return res.status(404).json({ success: false, error: "Ticket not found." });
  }

  // Generate QR image only for confirmed tickets
  let qrImage = null;
  if (ticket.status === "CONFIRMED" && ticket.qr_code_data) {
    qrImage = await generateQRImage(ticket.qr_code_data);
  }

  res.json({
    success: true,
    data: {
      ...ticket,
      qr_code_data: undefined, // don't expose raw signed data
      qrImage,
    },
  });
});

// ─── Cancel Ticket ─────────────────────────────────────────────────────────────

const cancelTicket = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findById(req.params.id, req.user.id);
  if (!ticket) {
    return res.status(404).json({ success: false, error: "Ticket not found." });
  }

  if (!["PENDING", "CONFIRMED"].includes(ticket.status)) {
    return res.status(400).json({
      success: false,
      error: `Cannot cancel a ticket with status: ${ticket.status}.`,
    });
  }

  // Check cancellation window (must be > 2h before journey)
  const journeyTime = new Date(ticket.journey_date);
  const hoursUntilJourney = (journeyTime - new Date()) / (1000 * 60 * 60);
  if (hoursUntilJourney < 2) {
    return res.status(400).json({
      success: false,
      error: "Tickets cannot be cancelled less than 2 hours before departure.",
    });
  }

  await withTransaction(async (client) => {
    // Cancel the ticket
    await client.query(
      `UPDATE tickets SET status = 'CANCELLED', cancelled_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [ticket.id]
    );
    // Release seats
    await Route.updateSeatCount(client, ticket.route_id, ticket.schedule_id, ticket.journey_date, -ticket.seat_count);
  });

  logger.info("Ticket cancelled", { ticketId: ticket.id, userId: req.user.id });

  res.json({
    success: true,
    message: "Ticket cancelled. Refund will be processed within 5–7 business days.",
  });
});

// ─── Validate Ticket (Driver / Admin) ─────────────────────────────────────────

const validateTicket = asyncHandler(async (req, res) => {
  const { qrData } = req.body;

  const verification = await verifyQRCode(qrData);
  if (!verification.valid) {
    return res.status(400).json({ success: false, error: verification.error, valid: false });
  }

  const { id: ticketId, userId } = verification.data;

  // Fetch ticket from DB and verify it's CONFIRMED
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    return res.status(404).json({ success: false, error: "Ticket record not found.", valid: false });
  }

  if (ticket.user_id !== userId) {
    logger.warn("QR user mismatch during validation", { ticketId, qrUserId: userId, ticketUserId: ticket.user_id });
    return res.status(400).json({ success: false, error: "QR code does not match ticket owner.", valid: false });
  }

  if (ticket.status !== "CONFIRMED") {
    return res.status(400).json({
      success: false,
      error: `Ticket is not valid for boarding. Status: ${ticket.status}`,
      valid: false,
    });
  }

  // Mark as used
  await Ticket.markUsed(ticket.id);
  logger.info("Ticket validated and marked USED", { ticketId: ticket.id });

  res.json({
    success: true,
    valid: true,
    message: "Ticket is valid. Passenger may board.",
    data: {
      passengerName: ticket.passenger_name,
      routeName: ticket.route_name,
      journeyDate: ticket.journey_date,
      seatCount: ticket.seat_count,
    },
  });
});

module.exports = { bookTicket, getMyTickets, getTicketById, cancelTicket, validateTicket };
