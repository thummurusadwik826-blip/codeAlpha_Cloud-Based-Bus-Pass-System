/**
 * routeController.js — Route listing, search, seat availability
 */

const Route = require("../models/Route");
const { asyncHandler } = require("../middleware/errorHandler");

const getAllRoutes = asyncHandler(async (req, res) => {
  const routes = await Route.getAll();
  res.json({ success: true, data: routes, count: routes.length });
});

const getRouteById = asyncHandler(async (req, res) => {
  const route = await Route.getById(req.params.id);
  if (!route) {
    return res.status(404).json({ success: false, error: "Route not found." });
  }
  res.json({ success: true, data: route });
});

const searchRoutes = asyncHandler(async (req, res) => {
  const { origin, destination, date } = req.query;
  const routes = await Route.search({ origin, destination, date });
  res.json({ success: true, data: routes, count: routes.length });
});

const getSeatAvailability = asyncHandler(async (req, res) => {
  const { id: routeId } = req.params;
  const { scheduleId, date } = req.query;

  if (!scheduleId || !date) {
    return res.status(400).json({
      success: false,
      error: "scheduleId and date query parameters are required.",
    });
  }

  const availability = await Route.getSeatAvailability(routeId, scheduleId, date);
  res.json({ success: true, data: availability });
});

module.exports = { getAllRoutes, getRouteById, searchRoutes, getSeatAvailability };
