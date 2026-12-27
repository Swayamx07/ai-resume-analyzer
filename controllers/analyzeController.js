const mongoose = require("mongoose");
const analysisService = require("../services/analysisService");
const resumeRepository = require("../repositories/resumeRepository");
const comparisonService = require("../services/comparisonService");
const extractTextFromPDF = require("../utils/pdfParser");
const { generateResumePdfReport } = require("../utils/pdfReportGenerator");
const logger = require("../utils/logger");

function getAuthenticatedUserId(req) {
    const rawId = req.user && (req.user._id || req.user);
    if (!rawId || !mongoose.Types.ObjectId.isValid(String(rawId))) {
        return null;
    }
    return rawId;
}

exports.analyzeResume = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            await analysisService.safeUnlink(req.file?.path);
            return res.status(401).json({ message: "Authentication required" });
        }

        if (!req.file || !req.file.path) {
            return res.status(400).json({ message: "No resume file uploaded" });
        }

        const { role, roleId, roleKey, jobDescription, analysisMode, aiConsent } = req.body || {};
        const outcome = await analysisService.analyzeUploadedResume({
            userId,
            file: req.file,
            roleParams: { role, roleId, roleKey, jobDescription, analysisMode, aiConsent },
            requestId: req.requestId
        });

        return res.status(outcome.status).json(outcome.body);
    } catch (error) {
        logger.warn("analyze_resume_failed", {
            requestId: req.requestId,
            message: error?.message || "Resume analysis failed"
        });
        const isClientError = error instanceof extractTextFromPDF.PdfValidationError ||
            (error.message && (
                error.message.includes("PDF") ||
                error.message.includes("signature") ||
                error.message.includes("Corrupt")
            ));
        return res.status(isClientError ? 400 : 500).json({
            message: isClientError ? error.message : "Resume analysis failed"
        });
    }
};

exports.refreshCoaching = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid resume ID format" });
        }

        const { aiConsent, useGroq } = req.body || {};
        const updated = await analysisService.refreshCoachingForUser(id, userId, {
            aiConsent,
            useGroq,
            requestId: req.requestId
        });
        if (!updated) {
            return res.status(404).json({ message: "Resume analysis not found or unauthorized" });
        }

        return res.status(200).json(updated);
    } catch (err) {
        logger.error("refresh_coaching_error", { requestId: req.requestId, message: err.message });
        return res.status(500).json({ message: "Failed to regenerate coaching" });
    }
};

exports.getResumes = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const page = req.query.page ? Number.parseInt(String(req.query.page), 10) : null;
        const limit = req.query.limit ? Number.parseInt(String(req.query.limit), 10) : (page ? 20 : null);
        const summary = req.query.summary === "true";

        if ((page !== null && (!Number.isInteger(page) || page < 1)) ||
            (limit !== null && (!Number.isInteger(limit) || limit < 1))) {
            return res.status(400).json({ message: "Invalid pagination parameters" });
        }

        const result = await resumeRepository.findByUserId(userId, { page, limit, summary });
        return res.json(result);
    } catch (err) {
        console.error("Fetch resumes error:", err.message);
        return res.status(500).json({ message: "Failed to fetch resumes" });
    }
};

exports.getResumeById = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid resume ID format" });
        }

        const resume = await resumeRepository.findByIdForUser(id, userId);
        if (!resume) {
            return res.status(404).json({ message: "Resume analysis not found or unauthorized" });
        }
        return res.json(resume);
    } catch (err) {
        console.error("Fetch resume detail error:", err.message);
        return res.status(500).json({ message: "Failed to fetch resume analysis" });
    }
};

exports.downloadResumeReport = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid resume ID format" });
        }

        const resume = await resumeRepository.findByIdForUser(id, userId);
        if (!resume) {
            return res.status(404).json({ message: "Resume analysis not found or unauthorized" });
        }

        const pdfBuffer = generateResumePdfReport(resume);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="ats-report-${id}.pdf"`);
        res.setHeader("Content-Length", String(pdfBuffer.length));
        return res.status(200).send(pdfBuffer);
    } catch (err) {
        console.error("Download PDF report error:", err.message);
        return res.status(500).json({ message: "Failed to generate analysis report" });
    }
};

exports.compareResumes = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { baseId, targetId } = req.query;
        if (!baseId || !targetId) {
            return res.status(400).json({ message: "Both baseId and targetId query parameters are required" });
        }
        if (!mongoose.Types.ObjectId.isValid(String(baseId)) || !mongoose.Types.ObjectId.isValid(String(targetId))) {
            return res.status(400).json({ message: "Invalid resume ID format" });
        }
        if (String(baseId) === String(targetId)) {
            return res.status(400).json({ message: "Select two distinct analyses to compare" });
        }

        const comparison = await comparisonService.compareUserResumes(userId, String(baseId), String(targetId));
        if (!comparison) {
            return res.status(404).json({ message: "One or both resume analyses were not found or unauthorized" });
        }
        return res.json(comparison);
    } catch (err) {
        console.error("Compare resumes error:", err.message);
        return res.status(500).json({ message: "Failed to compare resume analyses" });
    }
};
