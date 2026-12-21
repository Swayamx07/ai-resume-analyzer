process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-for-unit-only-32chars";

const test = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");

const User = require("../models/User");
const authController = require("../controllers/authController");
const protect = require("../middleware/authMiddleware");
const app = require("../index");

function createMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        }
    };
    return res;
}

test("authController handles missing stored password hash cleanly with 401 and supports legacy mixed-case emails", async () => {
    const origFindOne = User.findOne;
    try {
        const validHash = await bcrypt.hash("CorrectPass123", 4);
        let calls = 0;

        User.findOne = (query) => {
            calls += 1;
            if (query && query.email instanceof RegExp) {
                assert.ok(query.email.test("LegacyUser@Example.com"));
                return Promise.resolve({
                    _id: new mongoose.Types.ObjectId(),
                    name: "Legacy User",
                    email: "LegacyUser@Example.com",
                    password: validHash
                });
            }
            return Promise.resolve(null);
        };

        const req = { body: { email: "legacyuser@example.com", password: "CorrectPass123" } };
        const res = createMockRes();
        await authController.login(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.ok(res.body.token);
        assert.strictEqual(calls, 2);

        // Missing stored password hash must return 401 instead of crashing bcrypt with 500
        User.findOne = () =>
            Promise.resolve({
                _id: new mongoose.Types.ObjectId(),
                name: "No Hash",
                email: "nohash@example.com"
            });

        const noHashRes = createMockRes();
        await authController.login({ body: { email: "nohash@example.com", password: "Password123" } }, noHashRes);
        assert.strictEqual(noHashRes.statusCode, 401);
        assert.strictEqual(noHashRes.body.message, "Invalid credentials");
    } finally {
        User.findOne = origFindOne;
    }
});

test("authController returns 503 when MongoDB connectivity fails instead of masking as 500", async () => {
    const origFindOne = User.findOne;
    try {
        User.findOne = () => {
            const err = new Error("Client must be connected before running operations");
            err.name = "MongoNotConnectedError";
            return Promise.reject(err);
        };

        const loginRes = createMockRes();
        await authController.login({ body: { email: "user@example.com", password: "Password123" } }, loginRes);
        assert.strictEqual(loginRes.statusCode, 503);
        assert.match(loginRes.body.message, /Database temporarily unavailable/i);

        const regRes = createMockRes();
        await authController.register(
            { body: { name: "Alex Morgan", email: "user@example.com", password: "Password123" } },
            regRes
        );
        assert.strictEqual(regRes.statusCode, 503);
    } finally {
        User.findOne = origFindOne;
    }
});

test("authMiddleware rejects null/undefined/malformed tokens with 401", async () => {
    for (const badHeader of ["Bearer undefined", "Bearer null", "Bearer ", "Token abc", undefined]) {
        const res = createMockRes();
        let nextCalled = false;
        await protect({ headers: { authorization: badHeader } }, res, () => {
            nextCalled = true;
        });
        assert.strictEqual(nextCalled, false);
        assert.strictEqual(res.statusCode, 401);
    }
});

test("index CORS allows both localhost:4173 and 127.0.0.1:4173 in non-production", async () => {
    const testApp = app.createApp();
    let srv;
    await new Promise((resolve) => {
        srv = testApp.listen(0, "127.0.0.1", resolve);
    });

    try {
        const port = srv.address().port;
        const okRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
            headers: { Origin: "http://127.0.0.1:4173" }
        });
        assert.strictEqual(okRes.status, 200);
        assert.strictEqual(okRes.headers.get("access-control-allow-origin"), "http://127.0.0.1:4173");

        const deniedRes = await fetch(`http://127.0.0.1:${port}/api/health`, {
            headers: { Origin: "https://evil.example.com" }
        });
        assert.strictEqual(deniedRes.status, 403);
    } finally {
        await new Promise((resolve) => srv.close(resolve));
    }
});
