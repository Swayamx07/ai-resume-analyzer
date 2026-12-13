const fs = require("fs");
const { PDFParse } = require("pdf-parse");

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const MAX_EXTRACTED_TEXT_CHARS = 200_000;
const DEFAULT_PARSE_TIMEOUT_MS = 10_000;

class PdfValidationError extends Error {
    constructor(message, code = "INVALID_PDF") {
        super(message);
        this.name = "PdfValidationError";
        this.status = 400;
        this.code = code;
    }
}

/**
 * Validates that a file exists, is within the byte limit, and begins at byte 0
 * with a valid %PDF-x.y header signature (preventing polyglot files with embedded %PDF-).
 *
 * @param {string} filePath - Path to file on disk.
 * @param {number} [maxBytes=MAX_PDF_BYTES] - Maximum allowed file size.
 * @returns {boolean} True if valid PDF header signature and size bounds hold.
 */
function validatePdfSignature(filePath, maxBytes = MAX_PDF_BYTES) {
    let fd;
    try {
        if (!filePath || typeof filePath !== "string" || !fs.existsSync(filePath)) {
            return false;
        }
        const stats = fs.statSync(filePath);
        if (!stats.isFile() || stats.size <= 0 || stats.size > maxBytes) {
            return false;
        }

        const header = Buffer.alloc(16);
        fd = fs.openSync(filePath, "r");
        const bytesRead = fs.readSync(fd, header, 0, 16, 0);
        if (bytesRead < 8) {
            return false;
        }

        const prefix = header.subarray(0, bytesRead).toString("ascii");
        return /^%PDF-\d\.\d/.test(prefix);
    } catch {
        return false;
    } finally {
        if (fd !== undefined) {
            try {
                fs.closeSync(fd);
            } catch (_) {}
        }
    }
}

function withTimeout(promise, timeoutMs, message) {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            reject(new PdfValidationError(message, "PDF_PARSE_TIMEOUT"));
        }, timeoutMs);
        if (typeof timer.unref === "function") timer.unref();
    });
    return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Extracts raw text from PDF using pure-JavaScript PDFParse with strict magic-byte validation,
 * file-size, page-count, character-count, and execution-timeout guards.
 *
 * @param {string} filePath - Absolute path to PDF file.
 * @param {Object} [options] - Optional limits for testing or custom enforcement.
 * @returns {Promise<string>} Extracted text with original casing.
 */
async function extractTextFromPDF(filePath, options = {}) {
    const maxBytes = options.maxBytes ?? MAX_PDF_BYTES;
    const maxPages = options.maxPages ?? MAX_PDF_PAGES;
    const maxChars = options.maxChars ?? MAX_EXTRACTED_TEXT_CHARS;
    const parseTimeoutMs = options.parseTimeoutMs ?? DEFAULT_PARSE_TIMEOUT_MS;

    if (!filePath || !fs.existsSync(filePath)) {
        throw new PdfValidationError("Uploaded PDF file not found on disk", "PDF_NOT_FOUND");
    }

    const stats = fs.statSync(filePath);
    if (!stats.isFile() || stats.size <= 0) {
        throw new PdfValidationError("Invalid PDF: Uploaded file is empty", "PDF_EMPTY");
    }
    if (stats.size > maxBytes) {
        throw new PdfValidationError("Invalid PDF: File exceeds maximum allowed size", "PDF_TOO_LARGE");
    }

    if (!validatePdfSignature(filePath, maxBytes)) {
        throw new PdfValidationError("Invalid PDF: File must begin with a valid %PDF-x.y header signature", "PDF_INVALID_SIGNATURE");
    }

    const dataBuffer = await fs.promises.readFile(filePath);

    let parser;
    try {
        parser = new PDFParse({ data: dataBuffer });

        const info = await withTimeout(
            parser.getInfo(),
            parseTimeoutMs,
            "PDF inspection timed out"
        );
        const pageCount = Number(info?.total || 0);
        if (!Number.isFinite(pageCount) || pageCount <= 0) {
            throw new PdfValidationError("Invalid PDF: Document contains no readable pages", "PDF_NO_PAGES");
        }
        if (pageCount > maxPages) {
            throw new PdfValidationError(
                `PDF exceeds maximum allowed page limit (${pageCount} > ${maxPages} pages)`,
                "PDF_PAGE_LIMIT_EXCEEDED"
            );
        }

        const result = await withTimeout(
            parser.getText(),
            parseTimeoutMs,
            "PDF text extraction timed out"
        );
        const pageTexts = Array.isArray(result?.pages)
            ? result.pages
                .map((p) => (typeof p?.text === "string" ? p.text.trim() : ""))
                .filter(Boolean)
            : [];
        const fallbackText = pageTexts.length > 0
            ? pageTexts.join("\n")
            : (result && typeof result.text === "string"
                ? result.text.replace(/^--\s*\d+\s+of\s+\d+\s*--$/gm, "").trim()
                : "");
        const text = fallbackText.trim();
        if (!text) {
            throw new PdfValidationError("PDF contains no extractable text", "PDF_NO_TEXT");
        }
        if (text.length > maxChars) {
            throw new PdfValidationError(
                `Extracted PDF text exceeds safe character limit (${maxChars})`,
                "PDF_TEXT_LIMIT_EXCEEDED"
            );
        }
        return text;
    } catch (parseError) {
        if (parseError instanceof PdfValidationError) {
            throw parseError;
        }
        throw new PdfValidationError(
            `PDF Parsing failed: ${parseError.message || "Corrupt or unreadable PDF"}`,
            "PDF_CORRUPT"
        );
    } finally {
        if (parser && typeof parser.destroy === "function") {
            try {
                await parser.destroy();
            } catch (_) {}
        }
    }
}

module.exports = extractTextFromPDF;
module.exports.validatePdfSignature = validatePdfSignature;
module.exports.PdfValidationError = PdfValidationError;
module.exports.MAX_PDF_BYTES = MAX_PDF_BYTES;
module.exports.MAX_PDF_PAGES = MAX_PDF_PAGES;
module.exports.MAX_EXTRACTED_TEXT_CHARS = MAX_EXTRACTED_TEXT_CHARS;
