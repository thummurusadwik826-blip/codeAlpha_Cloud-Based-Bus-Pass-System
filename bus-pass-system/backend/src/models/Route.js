/**
 * Route.js — Bus route data access layer with Redis caching
 */

const { query, withTransaction } = require("../config/database");
const { cacheGet, cacheSet, cacheDel, TTL } = require("../config/redis");

const Route = {
  /**
   * Get all active routes. Cached for 5 minutes.
   */
  async getAll() {
    const cacheKey = "routes:all";
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;

    const result = await query(
      `SELECT r.*, 
        COALESCE(
          json_agg(
            json_build_object(
              'id', rs.id,
              'departure_time', rs.departure_time,
              'arrival_time', rs.arrival_time,
              'days_of_week', rs.days_of_week
            ) ORDER BY rs.departure_time
          ) FILTER (WHERE rs.id IS NOT NULL), 
          '[]'
        ) AS schedules
       FROM routes r
       LEFT JOIN route_schedules rs ON rs.route_id = r.id AND rs.is_active = true
       WHERE r.is_active = true
       GROUP BY r.id
       ORDER BY r.name`,
      []
    );

    const routes = result.rows;
    await cacheSet(cacheKey, routes, TTL.ROUTES);
    return routes;
  },

  /**
   * Get a single route by ID. Cached.
   */
  async getById(id) {
    const cacheKey = `routes:${id}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return cached;

    const result = await query(
      `SELECT r.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', rs.id,
              'departure_time', rs.departure_time,
              'arrival_time', rs.arrival_time,
              'days_of_week', rs.days_of_week
            ) ORDER BY rs.departure_time
          ) FILTER (WHERE rs.id IS NOT NULL),
          '[]'
        ) AS schedules
       FROM routes r
       LEFT JOIN route_schedules rs ON rs.route_id = r.id AND rs.is_active = true
       WHERE r.id = $1 AND r.is_active = true
       GROUP BY r.id`,
      [id]
    );

    const route = result.rows[0] || null;
    if (route) await cacheSet(cacheKey, route, TTL.ROUTES);
    return route;
  },

  /**
   * Search routes by origin and/or destination (case-insensitive partial match).
   */
  async search({ origin, destination, date } = {}) {
    const conditions = ["r.is_active = true"];
    const values = [];
    let idx = 1;

    if (origin) {
      conditions.push(`LOWER(r.origin) LIKE LOWER($${idx++})`);
      values.push(`%${origin}%`);
    }
    if (destination) {
      conditions.push(`LOWER(r.destination) LIKE LOWER($${idx++})`);
      values.push(`%${destination}%`);
    }

    const result = await query(
      `SELECT r.*, 
        COALESCE(
          json_agg(
            json_build_object(
              'id', rs.id,
              'departure_time', rs.departure_time,
              'arrival_time', rs.arrival_time,
              'days_of_week', rs.days_of_week
            ) ORDER BY rs.departure_time
          ) FILTER (WHERE rs.id IS NOT NULL),
          '[]'
        ) AS schedules
       FROM routes r
       LEFT JOIN route_schedules rs ON rs.route_id = r.id AND rs.is_active = true
       WHERE ${conditions.join(" AND ")}
       GROUP BY r.id
       ORDER BY r.name`,
      values
    );
    return result.rows;
  },

  /**
   * Get real-time seat availability for a route+schedule+date.
   * Short cache (30s) since seats can change rapidly.
   */
  async getSeatAvailability(routeId, scheduleId, journeyDate) {
    const cacheKey = `seats:${routeId}:${scheduleId}:${journeyDate}`;
    const cached = await cacheGet(cacheKey);
    if (cached !== null) return cached;

    const result = await query(
      `SELECT 
        sa.total_seats,
        sa.booked_seats,
        (sa.total_seats - sa.booked_seats) AS available_seats
       FROM seat_availability sa
       WHERE sa.route_id = $1 AND sa.schedule_id = $2 AND sa.journey_date = $3`,
      [routeId, scheduleId, journeyDate]
    );

    if (result.rows.length === 0) {
      // No record yet — all seats available
      const schedResult = await query(
        `SELECT total_seats FROM routes WHERE id = $1`, [routeId]
      );
      const totalSeats = schedResult.rows[0]?.total_seats || 40;
      const availability = { total_seats: totalSeats, booked_seats: 0, available_seats: totalSeats };
      await cacheSet(cacheKey, availability, TTL.SEAT_AVAILABILITY);
      return availability;
    }

    await cacheSet(cacheKey, result.rows[0], TTL.SEAT_AVAILABILITY);
    return result.rows[0];
  },

  /**
   * Atomically update seat count inside a transaction.
   * delta = +N to book, -N to release.
   * Throws if not enough seats available.
   */
  async updateSeatCount(client, routeId, scheduleId, journeyDate, delta) {
    // Upsert the availability row with locking
    const result = await client.query(
      `INSERT INTO seat_availability (route_id, schedule_id, journey_date, total_seats, booked_seats)
       SELECT $1, $2, $3, r.total_seats, 0 FROM routes r WHERE r.id = $1
       ON CONFLICT (route_id, schedule_id, journey_date)
       DO UPDATE SET booked_seats = seat_availability.booked_seats + $4
       WHERE seat_availability.booked_seats + $4 >= 0
         AND seat_availability.booked_seats + $4 <= seat_availability.total_seats
       RETURNING booked_seats, total_seats`,
      [routeId, scheduleId, journeyDate, delta]
    );

    if (result.rowCount === 0) {
      throw new Error("Not enough seats available for this journey");
    }

    // Invalidate seat cache
    await cacheDel(`seats:${routeId}:${scheduleId}:${journeyDate}`);
    return result.rows[0];
  },

  /**
   * Invalidate all route caches (called after admin updates a route).
   */
  async invalidateCache(routeId = null) {
    if (routeId) {
      await cacheDel(`routes:${routeId}`);
    }
    await cacheDel("routes:all");
  },
};

module.exports = Route;
