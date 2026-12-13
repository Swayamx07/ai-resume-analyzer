const mongoose = require("mongoose");
const logger = require("../utils/logger");
const metrics = require("../utils/metrics");

let listenersAttached = false;

function attachDbListeners() {
    if (listenersAttached) return;
    listenersAttached = true;

    mongoose.connection.on("error", (err) => {
        metrics.recordDbError();
        logger.error("mongodb_connection_error", { message: err?.message || "Unknown DB error" });
    });

    mongoose.connection.on("disconnected", () => {
        logger.warn("mongodb_disconnected", {});
    });
}

const connectDB = async () => {
    attachDbListeners();
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("MongoDB Connected");
    } catch (err) {
        metrics.recordDbError();
        console.error(err.message);
        process.exit(1);
    }
};

module.exports = connectDB;
module.exports.attachDbListeners = attachDbListeners;
