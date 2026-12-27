process.env.NODE_ENV = "test";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const app = require("../index");

function requestText(server, method, reqPath) {
    return new Promise((resolve, reject) => {
        const addr = server.address();
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: addr.port,
                path: reqPath,
                method
            },
            (res) => {
                const chunks = [];
                res.on("data", (d) => chunks.push(d));
                res.on("end", () => {
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks).toString("utf8")
                    });
                });
            }
        );
        req.on("error", reject);
        req.end();
    });
}

test("P4-03: OpenAPI specification is valid JSON covering all live Express endpoints and renders via /api/docs", async () => {
    const specPath = path.join(ROOT, "docs", "openapi.json");
    const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));

    assert.equal(spec.openapi, "3.0.3");
    assert.ok(spec.components?.securitySchemes?.bearerAuth);

    const expectedPaths = [
        "/api/health",
        "/api/ready",
        "/api/docs/openapi.json",
        "/api/docs",
        "/api/auth/register",
        "/api/auth/login",
        "/api/jobs",
        "/api/jobs/by-key/{roleKey}",
        "/api/analyze",
        "/api/resumes",
        "/api/resumes/compare",
        "/api/resumes/{id}",
        "/api/resumes/{id}/report",
        "/api/resumes/{id}/refresh-coaching",
        "/api/jobs/recommend",
        "/api/recommendations",
        "/api/jobs/real",
        "/api/saved-jobs",
        "/api/saved-jobs/{id}",
        "/api/protected"
    ];

    for (const p of expectedPaths) {
        assert.ok(spec.paths && spec.paths[p], `Missing OpenAPI documentation for ${p}`);
    }

    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const jsonRes = await requestText(server, "GET", "/api/docs/openapi.json");
        assert.equal(jsonRes.status, 200);
        const parsed = JSON.parse(jsonRes.body);
        assert.equal(parsed.info.title, spec.info.title);

        const htmlRes = await requestText(server, "GET", "/api/docs");
        assert.equal(htmlRes.status, 200);
        assert.ok(htmlRes.headers["content-type"].includes("text/html"));
        assert.ok(htmlRes.body.includes("/api/analyze"));
        assert.ok(htmlRes.body.includes("/api/resumes/{id}/report"));
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test("P4-01 & P4-02/04/06: deployment templates, architecture, technical docs, and demo script exist without exposed secrets", () => {
    const filesToCheck = [
        ".env.example",
        "render.yaml",
        "client/vercel.json",
        "docs/DEPLOYMENT.md",
        "docs/ARCHITECTURE.md",
        "docs/TECHNICAL_DOCS.md",
        "docs/DEMO_SCRIPT.md",
        "README.md"
    ];

    for (const rel of filesToCheck) {
        const abs = path.join(ROOT, rel);
        assert.ok(fs.existsSync(abs), `Required Phase 4 artifact missing: ${rel}`);
        const content = fs.readFileSync(abs, "utf8");
        assert.ok(!/gsk_[0-9A-Za-z_-]{20,}/.test(content), `Potential exposed Groq API key in ${rel}`);
        assert.ok(!/AIza[0-9A-Za-z_-]{20,}/.test(content), `Potential exposed API key in ${rel}`);
        assert.ok(!/mongodb\+srv:\/\/[^<\s]+:[^<\s]+@/i.test(content), `Potential credentialed Mongo URI in ${rel}`);
    }

    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT, "client", "vercel.json"), "utf8"));
    assert.ok(Array.isArray(vercelConfig.rewrites));
    assert.equal(vercelConfig.rewrites[0].destination, "/index.html");
    const headerNames = (vercelConfig.headers?.[0]?.headers || []).map((h) => h.key.toLowerCase());
    assert.ok(headerNames.includes("content-security-policy"), "Expected Content-Security-Policy header in vercel.json");

    const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
    assert.ok(envExample.includes("CORS_ORIGIN="));
    assert.ok(envExample.includes("GROQ_API_KEY="), "GROQ_API_KEY placeholder must be documented in .env.example");
    assert.ok(envExample.includes("GROQ_MODEL="), "GROQ_MODEL placeholder must be documented in .env.example");
});
