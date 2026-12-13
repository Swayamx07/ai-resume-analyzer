const express = require("express");
const protect = require("../middleware/authMiddleware");
const jobController = require("../controllers/jobController");

const router = express.Router();

router.get("/", protect, jobController.recommendForUser);

module.exports = router;
