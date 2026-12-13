const express = require("express");
const protect = require("../middleware/authMiddleware");
const savedJobController = require("../controllers/savedJobController");

const router = express.Router();

router.post("/", protect, savedJobController.saveJob);
router.get("/", protect, savedJobController.listSavedJobs);
router.delete("/:id", protect, savedJobController.removeSavedJob);

module.exports = router;
