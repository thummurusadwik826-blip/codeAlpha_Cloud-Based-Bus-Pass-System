/**
 * pricing.test.js — Server-side pricing engine tests
 *
 * These tests verify that:
 *  - Prices are always calculated server-side
 *  - Peak hour surcharges are applied correctly
 *  - Discount codes work
 *  - Edge cases are handled
 */

const {
  calculateTicketPrice,
  calculatePassPrice,
  calculatePassExpiry,
  isPeakHour,
  getDiscountFraction,
} = require("../src/utils/pricing");

// Sample route matching DB schema
const mockRoute = {
  id: 1,
  name: "City Centre Express",
  base_fare: "4.50",
  distance_km: 25.5,
};

const shortRoute = { id: 2, name: "Shuttle", base_fare: "2.50", distance_km: 8 };

// ─── isPeakHour ────────────────────────────────────────────────────────────

describe("isPeakHour", () => {
  it("returns true for Monday 8am", () => {
    const date = new Date("2025-01-06T08:00:00"); // Monday
    expect(isPeakHour(date)).toBe(true);
  });

  it("returns true for Friday 17:30", () => {
    const date = new Date("2025-01-10T17:30:00"); // Friday
    expect(isPeakHour(date)).toBe(true);
  });

  it("returns false for Saturday 8am", () => {
    const date = new Date("2025-01-11T08:00:00"); // Saturday
    expect(isPeakHour(date)).toBe(false);
  });

  it("returns false for Monday midday", () => {
    const date = new Date("2025-01-06T12:00:00");
    expect(isPeakHour(date)).toBe(false);
  });

  it("returns false for Sunday 18:00", () => {
    const date = new Date("2025-01-12T18:00:00"); // Sunday
    expect(isPeakHour(date)).toBe(false);
  });
});

// ─── getDiscountFraction ───────────────────────────────────────────────────

describe("getDiscountFraction", () => {
  it("returns 0.10 for STUDENT10", () => {
    expect(getDiscountFraction("STUDENT10")).toBe(0.10);
  });

  it("is case-insensitive", () => {
    expect(getDiscountFraction("student10")).toBe(0.10);
  });

  it("returns 0 for invalid code", () => {
    expect(getDiscountFraction("FAKECODE")).toBe(0);
  });

  it("returns 0 for null", () => {
    expect(getDiscountFraction(null)).toBe(0);
  });
});

// ─── calculateTicketPrice ─────────────────────────────────────────────────

describe("calculateTicketPrice", () => {
  const offPeakDate = new Date("2025-01-06T12:00:00"); // Monday noon
  const peakDate = new Date("2025-01-06T08:00:00");    // Monday 8am

  it("calculates correct price for 1 seat off-peak", () => {
    const { total, breakdown } = calculateTicketPrice(mockRoute, offPeakDate, 1);
    // base_fare 4.50 + distance surcharge: (25.5 - 10) * 0.05 = 0.775 → 0.78
    const expected = 4.50 + (25.5 - 10) * 0.05;
    expect(total).toBeCloseTo(Math.round(expected * 100) / 100, 2);
    expect(breakdown.seatCount).toBe(1);
    expect(breakdown.peakSurcharge).toBe(0);
  });

  it("applies peak surcharge on Monday 8am", () => {
    const { total: offPeak } = calculateTicketPrice(mockRoute, offPeakDate, 1);
    const { total: peak } = calculateTicketPrice(mockRoute, peakDate, 1);
    expect(peak).toBeGreaterThan(offPeak);
  });

  it("multiplies correctly for 3 seats", () => {
    const { total: one } = calculateTicketPrice(shortRoute, offPeakDate, 1);
    const { total: three } = calculateTicketPrice(shortRoute, offPeakDate, 3);
    expect(three).toBeCloseTo(one * 3, 1);
  });

  it("applies STUDENT10 discount", () => {
    const { total: noDiscount } = calculateTicketPrice(mockRoute, offPeakDate, 1);
    const { total: withDiscount } = calculateTicketPrice(mockRoute, offPeakDate, 1, "STUDENT10");
    expect(withDiscount).toBeLessThan(noDiscount);
    expect(withDiscount).toBeCloseTo(noDiscount * 0.9, 2);
  });

  it("throws for 0 seats", () => {
    expect(() => calculateTicketPrice(mockRoute, offPeakDate, 0)).toThrow();
  });

  it("throws for 11 seats", () => {
    expect(() => calculateTicketPrice(mockRoute, offPeakDate, 11)).toThrow();
  });

  it("throws for invalid route", () => {
    expect(() => calculateTicketPrice({}, offPeakDate, 1)).toThrow();
  });
});

// ─── calculatePassPrice ────────────────────────────────────────────────────

describe("calculatePassPrice", () => {
  it("WEEKLY pass costs more than DAILY", () => {
    const { total: daily } = calculatePassPrice("DAILY", mockRoute);
    const { total: weekly } = calculatePassPrice("WEEKLY", mockRoute);
    expect(weekly).toBeGreaterThan(daily);
  });

  it("MONTHLY pass costs more than WEEKLY", () => {
    const { total: weekly } = calculatePassPrice("WEEKLY", mockRoute);
    const { total: monthly } = calculatePassPrice("MONTHLY", mockRoute);
    expect(monthly).toBeGreaterThan(weekly);
  });

  it("throws for invalid pass type", () => {
    expect(() => calculatePassPrice("ANNUAL", mockRoute)).toThrow();
  });

  it("returns correct validDays for WEEKLY", () => {
    const { validDays } = calculatePassPrice("WEEKLY", mockRoute);
    expect(validDays).toBe(7);
  });

  it("returns correct validDays for MONTHLY", () => {
    const { validDays } = calculatePassPrice("MONTHLY", mockRoute);
    expect(validDays).toBe(30);
  });
});

// ─── calculatePassExpiry ───────────────────────────────────────────────────

describe("calculatePassExpiry", () => {
  const start = new Date("2025-01-01T00:00:00");

  it("DAILY expires after 1 day", () => {
    const expiry = calculatePassExpiry(start, "DAILY");
    expect(expiry.getDate()).toBe(2);
  });

  it("WEEKLY expires after 7 days", () => {
    const expiry = calculatePassExpiry(start, "WEEKLY");
    expect(expiry.getDate()).toBe(8);
  });

  it("MONTHLY expires after 1 month", () => {
    const expiry = calculatePassExpiry(start, "MONTHLY");
    expect(expiry.getMonth()).toBe(1); // February
  });

  it("throws for invalid type", () => {
    expect(() => calculatePassExpiry(start, "ANNUAL")).toThrow();
  });
});
