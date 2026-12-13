const User = require("../models/User");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(rawEmail) {
    if (typeof rawEmail !== "string") return "";
    return rawEmail.trim().toLowerCase();
}

exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 100) {
            return res.status(400).json({ message: "Name must be between 2 and 100 characters" });
        }

        const normalizedEmail = normalizeEmail(email);
        if (!normalizedEmail || normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
            return res.status(400).json({ message: "A valid email address is required" });
        }

        if (typeof password !== "string" || password.length < 8 || password.length > 128) {
            return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
        }

        const existing = await User.findOne({ email: normalizedEmail }).lean();
        if (existing) {
            return res.status(409).json({ message: "User exists" });
        }

        const hashed = await bcrypt.hash(password, 10);
        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashed
        });

        return res.status(201).json({
            message: "User registered",
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });
    } catch (err) {
        if (err && err.code === 11000) {
            return res.status(409).json({ message: "User exists" });
        }
        console.error("Register error:", err.message);
        return res.status(500).json({ message: "Registration failed" });
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        const normalizedEmail = normalizeEmail(email);
        if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail) || typeof password !== "string" || !password || password.length > 128) {
            return res.status(400).json({ message: "Valid email and password are required" });
        }

        if (!process.env.JWT_SECRET) {
            console.error("Login configuration error: JWT_SECRET is missing");
            return res.status(500).json({ message: "Authentication service misconfigured" });
        }

        const user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
            expiresIn: "7d"
        });

        return res.json({
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });
    } catch (err) {
        console.error("Login error:", err.message);
        return res.status(500).json({ message: "Login failed" });
    }
};
