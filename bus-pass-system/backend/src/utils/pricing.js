/**
 * pricing.js — Server-side pricing engine
 *
 * SECURITY: All prices are computed here, server-side.
 * Client-supplied prices are NEVER trusted.
 *
 * Pricing rules:
 *  - Base fare × distance multiplier
 *  - Peak hour surcharge (7-9am, 5-7pm weekdays)
 *  - Pass type discounts
 *  - Validated discount codes
 */

const logger = require("./logger");

// ─── Constants ────────────────────────────────────────────────────────────────

const DISTANCE_MULTIPLIER = 0.05;   // £ per km beyond 10km
const BASE_DISTANCE_KM = 10;
const PEAK_SURCHARGE = 0.20;        // 20% surcharge during peak hours

const PASS_PRICING = {
  DAILY: { multiplier: 2.5, name: "Daily Pass" },
  WEEKLY: { multiplier: 12, name: "Weekly Pass" },
  MONTHLY: { multiplier: 40, name: "Monthly Pass" },
};

// Discount codes stored here in production should come from the DB
const DISCOUNT_CODES = {
  STUDENT10: { discount: 0.10, description: "10% student discount", maxUses: 1000 },
  SENIOR20: { discount: 0.20, description: "20% senior discount", maxUses: 1000 },
  WELCOME5: { discount: 0.05, description: "5% first-time discount", maxUses: 1 },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Determine if a given date/time falls in peak hours.
 * Peak: Mon–Fri, 07:00–09:00 or 17:00–19:00
 */
const isPeakHour = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  const day = d.getDay(); // 0=Sun, 6=Sat
  const hour = d.getHours();

  const isWeekday = day >= 1 && day <= 5;
  const isMorningPeak = hour >= 7 && hour < 9;
  const isEveningPeak = hour >= 17 && hour < 19;

  return isWeekday && (isMorningPeak || isEveningPeak);
};

/**
 * Validate a discount code and return the discount fraction (0–1).
 * Returns 0 if code is invalid.
 */
const getDiscountFraction = (code) => {
  if (!code) return 0;
  const upper = code.toUpperCase().trim();
  const entry = DISCOUNT_CODES[upper];
  if (!entry) return 0;
  return entry.discount;
};

// ─── Ticket Price Calculator ──────────────────────────────────────────────────

/**
 * Calculate the price for a single-journey ticket booking.
 *
 * @param {object} route - Route record from DB (must include base_fare, distance_km)
 * @param {Date}   journeyDate - Date/time of travel
 * @param {number} seatCount - Number of seats
 * @param {string} [discountCode] - Optional discount code
 * @returns {{ total: number, breakdown: object }}
 */
const calculateTicketPrice = (route, journeyDate, seatCount, discountCode = null) => {
  if (!route || !route.base_fare || !route.distance_km) {
    throw new Error("Invalid route data for pricing calculation");
  }
  if (seatCount < 1 || seatCount > 10) {
    throw new Error("Seat count must be between 1 and 10");
  }

  // Base fare from route definition
  let pricePerSeat = parseFloat(route.base_fare);

  // Distance surcharge beyond base distance
  if (route.distance_km > BASE_DISTANCE_KM) {
    const extraKm = route.distance_km - BASE_DISTANCE_KM;
    pricePerSeat += extraKm * DISTANCE_MULTIPLIER;
  }

  // Peak hour surcharge
  const peak = isPeakHour(journeyDate);
  if (peak) {
    pricePerSeat *= 1 + PEAK_SURCHARGE;
  }

  // Round to 2dp before applying seat multiplier
  pricePerSeat = Math.round(pricePerSeat * 100) / 100;

  let subtotal = pricePerSeat * seatCount;

  // Discount
  const discountFraction = getDiscountFraction(discountCode);
  const discountAmount = Math.round(subtotal * discountFraction * 100) / 100;
  const total = Math.round((subtotal - discountAmount) * 100) / 100;

  const breakdown = {
    baseFarePerSeat: parseFloat(route.base_fare),
    pricePerSeat,
    seatCount,
    subtotal,
    peakSurcharge: peak ? Math.round(pricePerSeat * PEAK_SURCHARGE * seatCount * 100) / 100 : 0,
    discountCode: discountCode || null,
    discountFraction,
    discountAmount,
    total,
    currency: "GBP",
  };

  logger.debug("Ticket price calculated", breakdown);
  return { total, breakdown };
};

// ─── Pass Price Calculator ────────────────────────────────────────────────────

/**
 * Calculate the price of a bus pass.
 *
 * @param {string} passType - "DAILY" | "WEEKLY" | "MONTHLY"
 * @param {object} route - Route record from DB
 * @param {string} [discountCode] - Optional discount code
 * @returns {{ total: number, breakdown: object, validDays: number }}
 */
const calculatePassPrice = (passType, route, discountCode = null) => {
  const passConfig = PASS_PRICING[passType];
  if (!passConfig) {
    throw new Error(`Invalid pass type: ${passType}. Must be DAILY, WEEKLY, or MONTHLY.`);
  }

  const baseFare = parseFloat(route.base_fare);
  let price = baseFare * passConfig.multiplier;

  const discountFraction = getDiscountFraction(discountCode);
  const discountAmount = Math.round(price * discountFraction * 100) / 100;
  const total = Math.round((price - discountAmount) * 100) / 100;

  const validDays = passType === "DAILY" ? 1 : passType === "WEEKLY" ? 7 : 30;

  const breakdown = {
    passType,
    passName: passConfig.name,
    baseFare,
    multiplier: passConfig.multiplier,
    subtotal: Math.round(price * 100) / 100,
    discountCode: discountCode || null,
    discountFraction,
    discountAmount,
    total,
    validDays,
    currency: "GBP",
  };

  logger.debug("Pass price calculated", breakdown);
  return { total, breakdown, validDays };
};

// ─── Pass Expiry Calculator ───────────────────────────────────────────────────

/**
 * Calculate pass valid_until date from valid_from + type.
 */
const calculatePassExpiry = (validFrom, passType) => {
  const start = validFrom instanceof Date ? validFrom : new Date(validFrom);
  const expiry = new Date(start);

  switch (passType) {
    case "DAILY":
      expiry.setDate(expiry.getDate() + 1);
      break;
    case "WEEKLY":
      expiry.setDate(expiry.getDate() + 7);
      break;
    case "MONTHLY":
      expiry.setMonth(expiry.getMonth() + 1);
      break;
    default:
      throw new Error(`Unknown pass type: ${passType}`);
  }

  return expiry;
};

module.exports = {
  calculateTicketPrice,
  calculatePassPrice,
  calculatePassExpiry,
  isPeakHour,
  getDiscountFraction,
  PASS_PRICING,
};
