const express = require("express");
const { authenticate } = require("../middleware/auth");
const { validate, schemas } = require("../middleware/validation");
const {
  register, login, logout, refreshToken, getProfile, updateProfile,
} = require("../controllers/authController");

const router = express.Router();

router.post("/register", validate(schemas.register), register);
router.post("/login", validate(schemas.login), login);
router.post("/logout", authenticate, logout);
router.post("/refresh", validate(schemas.refreshToken), refreshToken);
router.get("/me", authenticate, getProfile);
router.patch("/me", authenticate, updateProfile);

module.exports = router;
