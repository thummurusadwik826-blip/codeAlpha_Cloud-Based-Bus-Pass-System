const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { validate, schemas } = require("../middleware/validation");
const {
  bookTicket, getMyTickets, getTicketById, cancelTicket, validateTicket,
} = require("../controllers/ticketController");

const router = express.Router();

// All ticket routes require authentication
router.use(authenticate);

router.post("/book", validate(schemas.bookTicket), bookTicket);
router.get("/", getMyTickets);
router.get("/:id", getTicketById);
router.delete("/:id", cancelTicket);
router.post("/:id/validate", authorize("driver", "admin"), validate(schemas.validateTicket), validateTicket);

module.exports = router;
