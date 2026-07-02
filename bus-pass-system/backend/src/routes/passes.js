const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const { validate, schemas } = require("../middleware/validation");
const { purchasePass, getMyPasses, getPassById, cancelPass, validatePass } = require("../controllers/passController");

const router = express.Router();

router.use(authenticate);

router.post("/purchase", validate(schemas.purchasePass), purchasePass);
router.get("/", getMyPasses);
router.get("/:id", getPassById);
router.delete("/:id", cancelPass);
router.post("/:id/validate", authorize("driver", "admin"), validate(schemas.validateTicket), validatePass);

module.exports = router;
