const express = require("express");
const protect = require("../middleware/authMiddleware");
const jobController = require("../controllers/jobController");

const router = express.Router();

router.get("/", jobController.listRoles);
router.get("/by-key/:roleKey", jobController.getRoleByKey);
router.get("/recommend", protect, jobController.recommendForUser);

module.exports = router;
