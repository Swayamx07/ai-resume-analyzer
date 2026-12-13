const fs = require("fs");
const { PDFParse } = require("pdf-parse");

/**
 * Validates PDF header signature (%PDF-).
 * Reads the first 1024 bytes of the file to verify the standard PDF magic bytes.
 * @param {string} filePath - Path to file.
 * @returns {boolean} True if valid %PDF- header signature exists.
 */
function validatePdfSignature(filePath) {
    try {
        if (!filePath || !fs.existsSync(filePath)) return false;
        const buffer = Buffer.alloc(1024);
        const fd = fs.openSync(filePath, "r");
        const bytesRead = fs.readSync(fd, buffer, 0, 1024, 0);
        fs.closeSync(fd);
        return buffer.slice(0, bytesRead).toString("utf8").includes("%PDF-");
    } catch {
        return false;
    }
}

/**
 * Extracts raw text from PDF using pure-JavaScript PDFParse.
 * Validates %PDF- signature, preserves original casing, and handles parser errors without crashing.
 *
 * @param {string} filePath - Absolute path to PDF file.
 * @returns {Promise<string>} Extracted text with original casing.
 */
async function extractTextFromPDF(filePath) {
    if (!filePath || !fs.existsSync(filePath)) {
        throw new Error("File not found on disk");
    }

    // 1. Signature validation (%PDF-)
    if (!validatePdfSignature(filePath)) {
        throw new Error("Invalid PDF: File missing %PDF- header signature");
    }

    // 2. Read file into buffer
    const dataBuffer = fs.readFileSync(filePath);

    // 3. Parse with pure JavaScript PDFParse
    let parser;
    try {
        parser = new PDFParse({ data: dataBuffer });
        const result = await parser.getText();
        return (result && typeof result.text === "string") ? result.text.trim() : "";
    } catch (parseError) {
        throw new Error(`PDF Parsing failed: ${parseError.message || "Corrupt or unreadable PDF"}`);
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
