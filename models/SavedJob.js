const mongoose = require("mongoose");

const savedJobSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    title: String,
    company: String,
    location: String,
    link: String
}, { timestamps: true });

savedJobSchema.index({ user: 1, createdAt: -1 });
savedJobSchema.index({ user: 1, link: 1 });

module.exports = mongoose.model("SavedJob", savedJobSchema);