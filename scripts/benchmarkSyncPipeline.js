process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "benchmark-jwt-secret";

const fs = require("fs");
const path = require("path");
const os = require("os");
const mongoose = require("mongoose");

const BENCH_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-bench-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = BENCH_UPLOAD_DIR;
const BENCH_DB_URI = (process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017") + "/ai-resume-analyzer-bench";

// Stub AI with 0ms deterministic return to isolate PDF + Skill + S2 + DB latency
const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: async () => ({
        summary: "Bench",
        strengths: ["JS"],
        missingSkills: [],
        suggestions: ["None"],
        careerAdvice: "None"
    })
};

const app = require("../index");
const JobRole = require("../models/JobRole");

function buildPdf() {
    const streamBody = "BT\n/F1 11 Tf\n50 750 Td\n(Skills: JavaScript, TypeScript, React, Node.js, MongoDB, Docker, Git) Tj\nET";
    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, "utf8")} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const o of objects) { offsets.push(Buffer.byteLength(pdf)); pdf += o; }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 6\n0000000000 65535 f \n` + offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(pdf, "utf8");
}

async function main() {
    fs.mkdirSync(BENCH_UPLOAD_DIR, { recursive: true });
    await mongoose.connect(BENCH_DB_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();

    await JobRole.create({
        roleKey: "full-stack-developer",
        title: "Full Stack Developer",
        displayTitle: "Full Stack Developer",
        normalizedTitle: "full stack developer",
        requiredSkills: ["javascript", "react", "node.js", "mongodb", "docker"],
        mergedRequiredSkills: ["javascript", "react", "node.js", "mongodb", "docker"],
        optionalSkills: [],
        verifiableSkillCount: 5,
        unverifiableRequirements: [],
        needsDataReview: false,
        canReliablyEvaluate: true
    });

    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    try {
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Bench User", email: "bench@example.com", password: "Password123!" })
        });
        const token = (await (await fetch(`${baseUrl}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "bench@example.com", password: "Password123!" })
        })).json()).token;

        const pdfBuf = buildPdf();
        const seqTimings = [];
        for (let i = 0; i < 10; i++) {
            const form = new FormData();
            form.append("resume", new Blob([pdfBuf], { type: "application/pdf" }), `bench-${i}.pdf`);
            form.append("roleKey", "full-stack-developer");
            const t0 = performance.now();
            const r = await fetch(`${baseUrl}/analyze`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
            await r.json();
            seqTimings.push(performance.now() - t0);
        }

        const tConc0 = performance.now();
        await Promise.all(
            Array.from({ length: 5 }, (_, i) => {
                const form = new FormData();
                form.append("resume", new Blob([pdfBuf], { type: "application/pdf" }), `conc-${i}.pdf`);
                form.append("roleKey", "full-stack-developer");
                return fetch(`${baseUrl}/analyze`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form }).then((r) => r.json());
            })
        );
        const concTotalMs = performance.now() - tConc0;

        const avgMs = seqTimings.reduce((a, b) => a + b, 0) / seqTimings.length;
        const maxMs = Math.max(...seqTimings);
        const minMs = Math.min(...seqTimings);
        console.log("P3-03_BENCHMARK_RESULT:", JSON.stringify({
            sequentialRuns: seqTimings.length,
            localPipelineMinMs: Number(minMs.toFixed(1)),
            localPipelineAvgMs: Number(avgMs.toFixed(1)),
            localPipelineMaxMs: Number(maxMs.toFixed(1)),
            concurrent5BatchTotalMs: Number(concTotalMs.toFixed(1)),
            redisAvailableLocally: false
        }, null, 2));
    } finally {
        await new Promise((r) => server.close(r));
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
        fs.rmSync(BENCH_UPLOAD_DIR, { recursive: true, force: true });
    }
}

if (require.main === module) {
    main().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
