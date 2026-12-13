const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

        fileName: String,

        detectedSkills: [String],

        matchScore: Number,

        role: String,

        missingSkills: [String],

        aiFeedback: {
            summary: String,
            strengths: [String],
            missingSkills: [String],
            suggestions: [String],
            careerAdvice: String,
        },

        structureScore: {
            type: Number,
            default: 0
        },

        sectionDetails: {
            contact: { type: Boolean, default: false },
            skills: { type: Boolean, default: false },
            education: { type: Boolean, default: false },
            experience: { type: Boolean, default: false },
            projects: { type: Boolean, default: false }
        },

        recommendedJobs: [
            {
                role: String,
                title: String,
                matchPercentage: Number,
                matchedSkills: [String],
                missingSkills: [String],
                description: String,
                level: String,
                salaryRange: String
            }
        ],
    },
    { timestamps: true }
);

module.exports = mongoose.model("Resume", resumeSchema);

