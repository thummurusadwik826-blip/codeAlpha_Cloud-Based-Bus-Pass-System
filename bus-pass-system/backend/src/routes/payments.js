const express = require("express");
const { authenticate } = require("../middleware/auth");
const { validate, schemas } = require("../middleware/validation");
const { createPaymentIntent, stripeWebhook, getPaymentHistory } = require("../controllers/paymentController");

const router = express.Router();

// Stripe webhook must use raw body — mounted before json middleware
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook
);

router.use(authenticate);

router.post("/intent", validate(schemas.createPaymentIntent), createPaymentIntent);
router.get("/history", getPaymentHistory);

module.exports = router;
