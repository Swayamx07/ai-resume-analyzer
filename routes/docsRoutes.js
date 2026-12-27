const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const OPENAPI_PATH = path.resolve(__dirname, "../docs/openapi.json");

let cachedSpec = null;

function loadOpenApiSpec() {
    if (!cachedSpec || process.env.NODE_ENV !== "production") {
        const raw = fs.readFileSync(OPENAPI_PATH, "utf8");
        cachedSpec = JSON.parse(raw);
    }
    return cachedSpec;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

router.get("/openapi.json", (req, res) => {
    try {
        const spec = loadOpenApiSpec();
        return res.status(200).json(spec);
    } catch {
        return res.status(500).json({ message: "OpenAPI specification unavailable" });
    }
});

router.get("/", (req, res) => {
    try {
        const spec = loadOpenApiSpec();
        const sections = Object.entries(spec.paths || {})
            .map(([routePath, methods]) => {
                const ops = Object.entries(methods)
                    .map(([method, meta]) => {
                        const responses = Object.entries(meta.responses || {})
                            .map(([status, r]) => `<li><code>${escapeHtml(status)}</code> &mdash; ${escapeHtml(r.description || "")}</li>`)
                            .join("");
                        const authTag = Array.isArray(meta.security) && meta.security.length > 0
                            ? '<span class="badge auth">Bearer JWT</span>'
                            : '<span class="badge pub">Public</span>';
                        return `
                            <details class="op" open>
                                <summary>
                                    <span class="method m-${escapeHtml(method)}">${escapeHtml(method.toUpperCase())}</span>
                                    <code class="path">${escapeHtml(routePath)}</code>
                                    ${authTag}
                                    <span class="sum">${escapeHtml(meta.summary || "")}</span>
                                </summary>
                                <div class="body">
                                    <ul>${responses}</ul>
                                </div>
                            </details>
                        `;
                    })
                    .join("");
                return ops;
            })
            .join("");

        const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(spec.info?.title || "API Docs")}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;background:#090d16;color:#f8fafc;margin:0;padding:2rem;line-height:1.5}
  main{max-width:960px;margin:0 auto}
  h1{margin:0 0 .5rem;font-size:1.75rem}
  p.desc{color:#94a3b8;margin:0 0 1.5rem}
  a.json-link{display:inline-block;margin-bottom:1.5rem;padding:.5rem .9rem;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:8px;font-size:.875rem;font-weight:600}
  details.op{background:#111827;border:1px solid rgba(148,163,184,.2);border-radius:10px;margin-bottom:.75rem;padding:.75rem 1rem}
  summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;list-style:none}
  .method{font-size:.75rem;font-weight:700;padding:.2rem .5rem;border-radius:6px;text-transform:uppercase}
  .m-get{background:#064e3b;color:#6ee7b7}.m-post{background:#1e3a8a;color:#93c5fd}.m-delete{background:#881337;color:#fda4af}
  .badge{font-size:.7rem;padding:.15rem .45rem;border-radius:999px}
  .badge.auth{background:#78350f;color:#fcd34d}.badge.pub{background:#1e293b;color:#cbd5e1}
  .path{font-weight:600;color:#e2e8f0}.sum{color:#94a3b8;font-size:.875rem}
  .body ul{margin:.65rem 0 0;padding-left:1.25rem;color:#cbd5e1;font-size:.875rem}
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(spec.info?.title || "API Documentation")} <small>(v${escapeHtml(spec.info?.version || "1.0.0")})</small></h1>
  <p class="desc">${escapeHtml(spec.info?.description || "")}</p>
  <a class="json-link" href="/api/docs/openapi.json">Download / Inspect Raw OpenAPI 3.0.3 JSON</a>
  ${sections}
</main>
</body>
</html>`;

        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.status(200).send(html);
    } catch {
        return res.status(500).json({ message: "Failed to render API docs" });
    }
});

module.exports = router;
