const mongoose = require("mongoose");

const jobRoleSchema = new mongoose.Schema({
    roleKey: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    title: {
        type: String,
        required: true
    },
    displayTitle: {
        type: String,
        required: true,
        index: true
    },
    normalizedTitle: {
        type: String,
        required: true,
        index: true
    },
    sourceRows: {
        type: [Number],
        default: []
    },
    sourceTitles: {
        type: [String],
        default: []
    },
    sourceDescriptions: {
        type: [String],
        default: []
    },
    requiredSkills: {
        type: [String],
        default: []
    },
    mergedRequiredSkills: {
        type: [String],
        default: []
    },
    optionalSkills: {
        type: [String],
        default: []
    },
    certifications: {
        type: [String],
        default: []
    },
    verifiableSkillCount: {
        type: Number,
        default: 0
    },
    unverifiableRequirements: {
        type: [String],
        default: []
    },
    needsDataReview: {
        type: Boolean,
        default: false
    },
    canReliablyEvaluate: {
        type: Boolean,
        default: true
    },
    description: {
        type: String,
        default: ""
    },
    level: String,
    salaryRange: String,
});

module.exports = mongoose.model("JobRole", jobRoleSchema);
