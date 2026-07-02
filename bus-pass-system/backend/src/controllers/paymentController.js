/**
 * paymentController.js — Stripe payment integration
 *
 * Security: Amount is always recalculated server-side.
 * The client never provides the price — only the booking parameters.
 */

const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const Ticket = require("../models/Ticket");
const Pass = require("../models/Pass");
const Payment = require("../models/Payment");
const Route = require("../models/Route");
const { calculateTicketPrice, calculatePassPrice } = require("../utils/pricing");
const { asyncHandler } = require("../middleware/errorHandler");
const logger = require("../utils/logger");

// ─── Create Payment Intent ────────────────────────────────────────────────────

const createPaymentIntent = asyncHandler(async (req, res) => {
  const { type, routeId, scheduleId, journeyDate, seatCount, passType, discountCode } = req.body;

  const route = await Route.getById(routeId);
  if (!route) {
    return res.status(404).json({ success: false, error: "Route not found." });
  }

  // ── SERVER-SIDE price calculation — client amount is NEVER used ──
  let totalGBP;
  let breakdown;
  let description;

  if (type === "TICKET") {
    ({ total: totalGBP, breakdown } = calculateTicketPrice(route, new Date(journeyDate), seatCount, discountCode));
    description = `Bus ticket: ${route.name} (${seatCount} seat${seatCount > 1 ? "s" : ""})`;
  } else if (type === "PASS") {
    ({ total: totalGBP, breakdown } = calculatePassPrice(passType, route, discountCode));
    description = `${passType} bus pass: ${route.name}`;
  } else {
    return res.status(400).json({ success: false, error: "Invalid payment type." });
  }

  // Stripe uses smallest currency unit (pence for GBP)
  const amountPence = Math.round(totalGBP * 100);

  // Create Stripe PaymentIntent
  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountPence,
    currency: "gbp",
    description,
    metadata: {
      userId: req.user.id,
      type,
      routeId: routeId.toString(),
      ...(type === "TICKET" ? { scheduleId, journeyDate, seatCount } : { passType }),
    },
    automatic_payment_methods: { enabled: true },
  });

  // Record pending payment
  await Payment.create({
    userId: req.user.id,
    amount: totalGBP,
    currency: "gbp",
    stripePaymentIntentId: paymentIntent.id,
    status: "PENDING",
    type,
    referenceId: null, // updated after ticket/pass creation
  });

  logger.info("Payment intent created", {
    intentId: paymentIntent.id,
    amount: totalGBP,
    type,
    userId: req.user.id,
  });

  res.json({
    success: true,
    data: {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: totalGBP,
      breakdown,
    },
  });
});

// ─── Stripe Webhook Handler ───────────────────────────────────────────────────

/**
 * Handles Stripe events: payment_intent.succeeded, payment_intent.payment_failed
 * IMPORTANT: Raw body is required for webhook signature verification.
 */
const stripeWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody || req.body, sig, webhookSecret);
  } catch (err) {
    logger.warn("Stripe webhook signature verification failed:", err.message);
    return res.status(400).json({ error: `Webhook error: ${err.message}` });
  }

  logger.info("Stripe webhook received", { type: event.type });

  switch (event.type) {
    case "payment_intent.succeeded": {
      const intent = event.data.object;
      await handlePaymentSuccess(intent);
      break;
    }
    case "payment_intent.payment_failed": {
      const intent = event.data.object;
      await Payment.updateStatus(intent.id, "FAILED");
      logger.warn("Payment failed", { intentId: intent.id });
      break;
    }
    default:
      logger.debug(`Unhandled Stripe event: ${event.type}`);
  }

  res.json({ received: true });
};

const handlePaymentSuccess = async (intent) => {
  const payment = await Payment.findByIntentId(intent.id);
  if (!payment) {
    logger.error("Payment record not found for intent", { intentId: intent.id });
    return;
  }

  await Payment.updateStatus(intent.id, "SUCCEEDED");

  // Activate the booking
  if (payment.type === "TICKET") {
    // Find the pending ticket for this intent and confirm it
    const { query } = require("../config/database");
    const result = await query(
      `UPDATE tickets SET status = 'CONFIRMED', payment_id = $1, updated_at = NOW()
       WHERE payment_intent_id = $2 AND status = 'PENDING'
       RETURNING id`,
      [payment.id, intent.id]
    );
    if (result.rowCount > 0) {
      logger.info("Ticket confirmed via webhook", { ticketId: result.rows[0].id });
    }
  } else if (payment.type === "PASS") {
    const { query } = require("../config/database");
    const result = await query(
      `UPDATE passes SET status = 'ACTIVE', payment_id = $1, updated_at = NOW()
       WHERE payment_intent_id = $2 AND status = 'PENDING'
       RETURNING id`,
      [payment.id, intent.id]
    );
    if (result.rowCount > 0) {
      logger.info("Pass activated via webhook", { passId: result.rows[0].id });
    }
  }
};

// ─── Payment History ──────────────────────────────────────────────────────────

const getPaymentHistory = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const payments = await Payment.findByUserId(req.user.id, {
    limit: parseInt(limit),
    offset,
  });

  res.json({ success: true, data: payments, page: parseInt(page) });
});

module.exports = { createPaymentIntent, stripeWebhook, getPaymentHistory };
