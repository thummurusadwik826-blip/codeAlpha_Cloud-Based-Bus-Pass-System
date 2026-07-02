const express = require("express");
const { getAllRoutes, getRouteById, searchRoutes, getSeatAvailability } = require("../controllers/routeController");

const router = express.Router();

router.get("/", getAllRoutes);
router.get("/search", searchRoutes);
router.get("/:id", getRouteById);
router.get("/:id/seats", getSeatAvailability);

module.exports = router;
