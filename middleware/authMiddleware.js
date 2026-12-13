const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

module.exports = async function protect(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        const match = typeof authHeader === "string"
            ? authHeader.match(/^Bearer\s+(.+)$/i)
            : null;
        const token = match ? match[1].trim() : null;

        if (!token) {
            return res.status(401).json({ message: "No token provided, authorization denied" });
        }

        if (!process.env.JWT_SECRET) {
            console.error("Auth middleware error: JWT_SECRET is missing");
            return res.status(500).json({ message: "Server authentication configuration error" });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            if (err.name === "TokenExpiredError") {
                return res.status(401).json({ message: "Token has expired" });
            }
            return res.status(401).json({ message: "Invalid or malformed token" });
        }

        if (!decoded || !decoded.id || !mongoose.Types.ObjectId.isValid(String(decoded.id))) {
            return res.status(401).json({ message: "Invalid or malformed token" });
        }

        const user = await User.findById(decoded.id).select("-password");
        if (!user) {
            return res.status(401).json({ message: "User not found or authorization revoked" });
        }

        req.user = user;
        next();
    } catch (error) {
        console.error("Auth middleware error:", error.message);
        return res.status(500).json({ message: "Server authentication error" });
    }
};
