const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");

const MAX_PDF_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const uploadDir = process.env.UPLOAD_TEMP_DIR
    ? path.resolve(process.env.UPLOAD_TEMP_DIR)
    : path.join(os.tmpdir(), "ai-resume-analyzer-uploads");

function ensureUploadDir() {
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true, mode: 0o700 });
    }
}

ensureUploadDir();

function sanitizeOriginalFilename(rawName) {
    const base = path.basename(String(rawName || "resume.pdf"));
    const piiRedacted = base
        .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "redacted")
        .replace(/(?:\+?\d[\d\s\-()]{6,}\d)/g, "redacted");
    const cleaned = piiRedacted
        .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "_")
        .trim();
    return (cleaned || "resume.pdf").slice(0, 120);
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        try {
            ensureUploadDir();
            cb(null, uploadDir);
        } catch (err) {
            cb(err);
        }
    },
    filename: (req, file, cb) => {
        // Pure cryptographic filename eliminates path traversal and special-char disk issues
        const randomName = `${Date.now()}-${crypto.randomBytes(16).toString("hex")}.pdf`;
        cb(null, randomName);
    }
});

const fileFilter = (req, file, cb) => {
    const rawName = typeof file.originalname === "string" ? file.originalname : "";
    if (!rawName || rawName.includes("\0") || /[\\/]/.test(rawName)) {
        return cb(new Error("Invalid upload filename"), false);
    }

    const base = path.basename(rawName);
    if (!base || base === "." || base === "..") {
        return cb(new Error("Invalid upload filename"), false);
    }
    const ext = path.extname(base).toLowerCase();
    const isPdfExt = ext === ".pdf";
    const isPdfMime = file.mimetype === "application/pdf" || file.mimetype === "application/x-pdf";

    if (isPdfExt && isPdfMime) {
        return cb(null, true);
    }
    return cb(new Error("Only PDF files (.pdf) are allowed"), false);
};

const upload = multer({
    storage,
    limits: {
        fileSize: MAX_PDF_FILE_SIZE_BYTES,
        files: 1,
        fields: 20,
        fieldSize: 128 * 1024
    },
    fileFilter
});

module.exports = upload;
module.exports.uploadDir = uploadDir;
module.exports.MAX_PDF_FILE_SIZE_BYTES = MAX_PDF_FILE_SIZE_BYTES;
module.exports.sanitizeOriginalFilename = sanitizeOriginalFilename;
