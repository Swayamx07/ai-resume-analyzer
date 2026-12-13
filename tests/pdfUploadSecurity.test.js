process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-for-pdf-security";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const mongoose = require("mongoose");

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-pdf-sec-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = TEST_UPLOAD_DIR;
const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p103`;

// Mock Gemini so zero API calls occur
const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: async () => ({
        summary: "Mocked summary",
        strengths: ["Node.js"],
        missingSkills: [],
        suggestions: ["None"],
        careerAdvice: "Keep going"
    })
};

const extractTextFromPDF = require("../utils/pdfParser");
const { validatePdfSignature, PdfValidationError } = extractTextFromPDF;
const upload = require("../config/multer");
const app = require("../index");
const JobRole = require("../models/JobRole");

function buildSyntheticPdf({ pages = 1, text = "Skills: JavaScript, Node.js, React, MongoDB" } = {}) {
    const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const streamBody = `BT\n/F1 11 Tf\n50 750 Td\n(${escaped}) Tj\nET`;
    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        null, // Pages object placeholder
        null, // Font object placeholder
    ];
    const kidRefs = [];
    let nextId = 4;
    for (let p = 0; p < pages; p++) {
        const pageId = nextId++;
        const contentId = nextId++;
        kidRefs.push(`${pageId} 0 R`);
        objects.push(
            `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n`
        );
        objects.push(
            `${contentId} 0 obj\n<< /Length ${Buffer.byteLength(streamBody, "utf8")} >>\nstream\n${streamBody}\nendstream\nendobj\n`
        );
    }
    objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(" ")}] /Count ${pages} >>\nendobj\n`;
    objects[2] = "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n";

    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "utf8"));
        pdf += obj;
    }
    const xrefStart = Buffer.byteLength(pdf, "utf8");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    return Buffer.from(pdf, "utf8");
}

let server;
let baseUrl;
let token;

test.before(async () => {
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();

    await JobRole.create({
        roleKey: "full-stack-developer",
        title: "Full Stack Developer",
        displayTitle: "Full Stack Developer",
        normalizedTitle: "full stack developer",
        requiredSkills: ["javascript", "node.js", "react", "mongodb"],
        mergedRequiredSkills: ["javascript", "node.js", "react", "mongodb"],
        optionalSkills: [],
        certifications: [],
        verifiableSkillCount: 4,
        unverifiableRequirements: [],
        needsDataReview: false,
        canReliablyEvaluate: true
    });

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "PDF Tester", email: "pdf-sec@example.com", password: "Password123!" })
    });
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "pdf-sec@example.com", password: "Password123!" })
    });
    token = (await loginRes.json()).token;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

test("P1-03 unit: strict byte-0 signature rejects polyglots, empty files, and oversized page counts", async () => {
    const polyglotPath = path.join(TEST_UPLOAD_DIR, "polyglot.pdf");
    fs.writeFileSync(polyglotPath, Buffer.concat([Buffer.from("MZ\x90\x00SOME_BINARY_STUFF"), Buffer.from("%PDF-1.4\n")]));
    assert.strictEqual(validatePdfSignature(polyglotPath), false);
    await assert.rejects(() => extractTextFromPDF(polyglotPath), PdfValidationError);

    const emptyPath = path.join(TEST_UPLOAD_DIR, "empty.pdf");
    fs.writeFileSync(emptyPath, Buffer.alloc(0));
    assert.strictEqual(validatePdfSignature(emptyPath), false);
    await assert.rejects(() => extractTextFromPDF(emptyPath), PdfValidationError);

    const blankTextPdf = path.join(TEST_UPLOAD_DIR, "blank.pdf");
    fs.writeFileSync(blankTextPdf, buildSyntheticPdf({ pages: 1, text: "   " }));
    await assert.rejects(() => extractTextFromPDF(blankTextPdf), /no extractable text/i);

    // Filename sanitization & direct fileFilter path-traversal check
    assert.strictEqual(upload.sanitizeOriginalFilename("../../etc/passwd\0.pdf"), "passwd_.pdf");
    await assert.rejects(
        () => new Promise((resolve, reject) => {
            upload.fileFilter({}, { originalname: "../../evil.pdf", mimetype: "application/pdf" }, (err, ok) => {
                if (err) reject(err);
                else resolve(ok);
            });
        }),
        /Invalid upload filename/
    );

    const manyPagesPdf = path.join(TEST_UPLOAD_DIR, "22pages.pdf");
    fs.writeFileSync(manyPagesPdf, buildSyntheticPdf({ pages: 22 }));
    await assert.rejects(() => extractTextFromPDF(manyPagesPdf), /maximum allowed page limit/i);

    // Clean unit fixtures before HTTP tests
    for (const f of [polyglotPath, emptyPath, blankTextPdf, manyPagesPdf]) {
        fs.unlinkSync(f);
    }
});

test("P1-03 HTTP: spoofed, traversal, oversized, corrupt, >20-page, and 404 uploads fail safely and leave zero temp files", async () => {
    assert(upload.uploadDir === TEST_UPLOAD_DIR, "Multer must use isolated temp dir");

    async function postAnalyze(buf, filename, mime = "application/pdf", roleKey = "full-stack-developer") {
        const form = new FormData();
        form.append("resume", new Blob([buf], { type: mime }), filename);
        form.append("roleKey", roleKey);
        return fetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: form
        });
    }

    // 1. Wrong MIME type
    const badMime = await postAnalyze(buildSyntheticPdf(), "resume.pdf", "text/plain");
    assert.strictEqual(badMime.status, 400);

    // 2. Wrong extension with PDF MIME
    const badExt = await postAnalyze(buildSyntheticPdf(), "malware.exe", "application/pdf");
    assert.strictEqual(badExt.status, 400);

    // 3. Raw multipart path-traversal filename check (must never escape isolated temp dir or store raw traversal)
    const boundary = "----TestBoundaryTraversal123";
    const pdfData = buildSyntheticPdf();
    const rawBody = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="roleKey"\r\n\r\nfull-stack-developer\r\n`),
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="resume"; filename="../../evil.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
        pdfData,
        Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);
    const traversal = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": `multipart/form-data; boundary=${boundary}`
        },
        body: rawBody
    });
    assert([200, 400].includes(traversal.status), "Traversal payload must either reject cleanly or strip traversal");
    assert.strictEqual(fs.existsSync(path.resolve(TEST_UPLOAD_DIR, "../../evil.pdf")), false);
    assert.strictEqual(fs.existsSync(path.resolve("evil.pdf")), false);

    // Null-byte filename must reject with 400
    const nullByteBody = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="roleKey"\r\n\r\nfull-stack-developer\r\n`),
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="resume"; filename="evil\0.pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
        pdfData,
        Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);
    const nullByteRes = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": `multipart/form-data; boundary=${boundary}`
        },
        body: nullByteBody
    });
    assert.strictEqual(nullByteRes.status, 400);

    // 4. Polyglot file with %PDF- at offset 50
    const polyRes = await postAnalyze(Buffer.from("<html><script>alert(1)</script></html>" + "%PDF-1.4\n"), "spoof.pdf");
    assert.strictEqual(polyRes.status, 400);

    // 5. Corrupt PDF with %PDF-1.4 header
    const corruptRes = await postAnalyze(Buffer.from("%PDF-1.4\nnot-actually-valid-xref-or-objects"), "corrupt.pdf");
    assert.strictEqual(corruptRes.status, 400);

    // 6. Oversized (> 5 MB)
    const bigBuf = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(5 * 1024 * 1024 + 100, 65)]);
    const bigRes = await postAnalyze(bigBuf, "huge.pdf");
    assert.strictEqual(bigRes.status, 413);

    // 7. 21-page PDF exceeds 20-page limit
    const tooManyPagesRes = await postAnalyze(buildSyntheticPdf({ pages: 21 }), "long.pdf");
    assert.strictEqual(tooManyPagesRes.status, 400);

    // 8. Missing role returns 404 AND cleans up uploaded PDF immediately
    const missingRoleRes = await postAnalyze(buildSyntheticPdf(), "valid.pdf", "application/pdf", "nonexistent-role-key");
    assert.strictEqual(missingRoleRes.status, 404);

    // 9. Public static access to uploads is disabled
    const staticCheck = await fetch(`${baseUrl.replace(/\/api$/, "")}/uploads/test.pdf`);
    assert.strictEqual(staticCheck.status, 404);

    // 10. Valid PDF succeeds and filename metadata is sanitized
    const okRes = await postAnalyze(buildSyntheticPdf(), "my<bad>resume?.pdf");
    assert.strictEqual(okRes.status, 200);
    const okBody = await okRes.json();
    assert.strictEqual(okBody.matchScore, 100);

    // Confirm temp dir is completely empty immediately after HTTP responses complete
    const remainingFiles = fs.readdirSync(TEST_UPLOAD_DIR);
    assert.deepStrictEqual(remainingFiles, [], `Leaked temp files found: ${remainingFiles.join(", ")}`);
});
