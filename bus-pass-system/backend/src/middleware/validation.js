/**
 * validation.js — Joi input validation middleware factory
 *
 * Usage:
 *   router.post('/register', validate(schemas.register), authController.register)
 */

const Joi = require("joi");

// ─── Validation Middleware ────────────────────────────────────────────────────

/**
 * Returns an Express middleware that validates req.body against a Joi schema.
 */
const validate = (schema, target = "body") => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[target], {
      abortEarly: false,    // collect all errors, not just the first
      stripUnknown: true,   // remove fields not in schema (prevents mass assignment)
      convert: true,        // coerce types where safe
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join("."),
        message: d.message.replace(/['"]/g, ""),
      }));
      return res.status(422).json({
        success: false,
        error: "Validation failed",
        details,
      });
    }

    // Replace req[target] with the validated+sanitized value
    req[target] = value;
    next();
  };
};

// ─── Schemas ──────────────────────────────────────────────────────────────────

const schemas = {
  // Auth
  register: Joi.object({
    fullName: Joi.string().min(2).max(100).required().label("Full name"),
    email: Joi.string().email().max(255).required().lowercase().label("Email"),
    password: Joi.string()
      .min(8)
      .max(72) // bcrypt limit
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
      .required()
      .label("Password")
      .messages({
        "string.pattern.base":
          "Password must contain uppercase, lowercase, number, and special character",
      }),
    phone: Joi.string()
      .pattern(/^\+?[0-9]{10,15}$/)
      .optional()
      .label("Phone"),
  }),

  login: Joi.object({
    email: Joi.string().email().required().lowercase().label("Email"),
    password: Joi.string().required().label("Password"),
  }),

  refreshToken: Joi.object({
    refreshToken: Joi.string().required().label("Refresh token"),
  }),

  // Ticket booking
  bookTicket: Joi.object({
    routeId: Joi.number().integer().positive().required().label("Route ID"),
    scheduleId: Joi.number().integer().positive().required().label("Schedule ID"),
    journeyDate: Joi.date().iso().min("now").required().label("Journey date"),
    seatCount: Joi.number().integer().min(1).max(10).required().label("Seat count"),
    discountCode: Joi.string().alphanum().max(20).optional().allow("").label("Discount code"),
    // paymentIntentId is provided after frontend Stripe confirmation
    paymentIntentId: Joi.string().max(255).optional().label("Payment intent ID"),
  }),

  cancelTicket: Joi.object({
    reason: Joi.string().max(500).optional().label("Cancellation reason"),
  }),

  validateTicket: Joi.object({
    qrData: Joi.string().required().label("QR data"),
  }),

  // Pass purchase
  purchasePass: Joi.object({
    passType: Joi.string().valid("DAILY", "WEEKLY", "MONTHLY").required().label("Pass type"),
    routeId: Joi.number().integer().positive().required().label("Route ID"),
    validFrom: Joi.date().iso().min("now").required().label("Valid from"),
    discountCode: Joi.string().alphanum().max(20).optional().allow("").label("Discount code"),
    paymentIntentId: Joi.string().max(255).optional().label("Payment intent ID"),
  }),

  // Payment
  createPaymentIntent: Joi.object({
    type: Joi.string().valid("TICKET", "PASS").required().label("Payment type"),
    // Ticket fields
    routeId: Joi.number().integer().positive().when("type", {
      is: "TICKET",
      then: Joi.required(),
    }),
    scheduleId: Joi.number().integer().positive().when("type", {
      is: "TICKET",
      then: Joi.required(),
    }),
    journeyDate: Joi.date().iso().when("type", {
      is: "TICKET",
      then: Joi.required(),
    }),
    seatCount: Joi.number().integer().min(1).max(10).when("type", {
      is: "TICKET",
      then: Joi.required(),
    }),
    // Pass fields
    passType: Joi.string().valid("DAILY", "WEEKLY", "MONTHLY").when("type", {
      is: "PASS",
      then: Joi.required(),
    }),
    // Shared
    discountCode: Joi.string().alphanum().max(20).optional().allow(""),
  }),

  // Route search
  searchRoutes: Joi.object({
    origin: Joi.string().max(100).optional(),
    destination: Joi.string().max(100).optional(),
    date: Joi.date().iso().optional(),
  }),

  // Pagination
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
  }),
};

module.exports = { validate, schemas };
