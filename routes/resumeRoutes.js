const express = require("express");
const multer = require("multer");
const upload = require("../config/multer");
const protect = require("../middleware/authMiddleware");
const analyzeController = require("../controllers/analyzeController");

function createResumeRouter({ analyzeLimiter } = {}) {
    const router = express.Router();
    const applyAnalyzeLimit = typeof analyzeLimiter === "function"
        ? analyzeLimiter
        : (req, res, next) => next();

    router.post(
        "/analyze",
        applyAnalyzeLimit,
        protect,
        (req, res, next) => {
            upload.single("resume")(req, res, (err) => {
                if (err instanceof multer.MulterError) {
                    if (err.code === "LIMIT_FILE_SIZE") {
                        return res.status(413).json({ message: "File size exceeds 5MB limit" });
                    }
                    return res.status(400).json({ message: err.message });
                } else if (err) {
                    return res.status(400).json({ message: err.message });
                }
                next();
            });
        },
        analyzeController.analyzeResume
    );

    router.get("/resumes", protect, analyzeController.getResumes);
    router.get("/resumes/compare", protect, analyzeController.compareResumes);
    router.get("/resumes/:id/report", protect, analyzeController.downloadResumeReport);
    router.post("/resumes/:id/refresh-coaching", protect, analyzeController.refreshCoaching);
    router.get("/resumes/:id", protect, analyzeController.getResumeById);

    router.get("/protected", protect, (req, res) => {
        res.json({ message: "Protected data accessed", user: req.user });
    });

    return router;
}

module.exports = createResumeRouter;
