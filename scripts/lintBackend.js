const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const SCAN_DIRS = ["config", "controllers", "data", "middleware", "models", "repositories", "routes", "scripts", "services", "tests", "utils"];

const jsFiles = [path.join(ROOT, "index.js")];
for (const dir of SCAN_DIRS) {
    const absDir = path.join(ROOT, dir);
    if (!fs.existsSync(absDir)) continue;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
        if (entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".mjs"))) {
            jsFiles.push(path.join(absDir, entry.name));
        }
    }
}

let failures = 0;
for (const file of jsFiles) {
    try {
        execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    } catch (err) {
        failures++;
        console.error(`Syntax error in ${path.relative(ROOT, file)}:\n${err.stderr?.toString() || err.message}`);
    }
}

console.log(`Backend syntax lint passed for ${jsFiles.length - failures}/${jsFiles.length} files.`);
if (failures > 0) {
    process.exit(1);
}
