const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
    {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

        fileName: String,

        detectedSkills: [String],

        matchScore: Number,

        scoreDisplay: String,

        evaluationStatus: {
            type: String,
            enum: ["COMPLETE_EVALUATION", "PARTIAL_EVALUATION", "NEEDS_REVIEW"],
            default: "COMPLETE_EVALUATION"
        },

        verifiableSkillCount: Number,

        totalRequirementsCount: Number,

        unverifiableCount: Number,

        needsDataReview: {
            type: Boolean,
            default: false
        },

        canReliablyEvaluate: {
            type: Boolean,
            default: true
        },

        unverifiableRequirements: {
            type: [String],
            default: []
        },

        role: String,

        roleId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "JobRole"
        },

        roleKey: String,

        roleSourceRows: {
            type: [Number],
            default: []
        },

        roleResolutionMethod: {
            type: String,
            enum: [
                "direct_id",
                "direct_key",
                "inferred_from_legacy_title",
                "job_description",
                "general_audit",
                "live_market_consensus",
                ""
            ],
            default: ""
        },

        legacyRoleInferred: {
            type: Boolean,
            default: false
        },

        analysisMode: {
            type: String,
            enum: ["role_template", "job_description", "general_audit", "live_market"],
            default: "role_template"
        },

        roleMatchScore: {
            type: Number,
            default: null
        },

        resumeQualityScore: {
            type: Number,
            default: null
        },

        evidenceStrengthScore: {
            type: Number,
            default: null
        },

        generalReadinessScore: {
            type: Number,
            default: null
        },

        evidenceBackedSkills: {
            type: [String],
            default: []
        },

        listedOnlySkills: {
            type: [String],
            default: []
        },

        independentlyVerifiedSkills: {
            type: [String],
            default: []
        },

        verificationStatus: {
            type: String,
            default: "NO_INDEPENDENT_VERIFICATION"
        },

        experienceDetails: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        scoreExplanation: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        privacyGuarantee: {
            rawTextPersisted: { type: Boolean, default: false },
            pdfPersisted: { type: Boolean, default: false },
            externalAiSent: { type: Boolean, default: false },
            directIdentifiersStripped: { type: Boolean, default: true }
        },

        aiConsentGiven: {
            type: Boolean,
            default: false
        },

        aiProvider: {
            type: String,
            enum: ["groq", "local", ""],
            default: "local"
        },

        aiModel: {
            type: String,
            default: ""
        },

        aiGeneratedAt: {
            type: Date,
            default: null
        },

        aiProcessingStatus: {
            type: String,
            enum: [
                "groq_success",
                "local_only_no_consent",
                "local_fallback_error",
                "local_fallback_sanitization_blocked",
                "local_fallback_unconfigured",
                "legacy"
            ],
            default: "local_only_no_consent"
        },

        aiStatusDetail: {
            type: String,
            default: ""
        },

        compositeScore: Number,

        compositeFormula: {
            type: String,
            default: ""
        },

        readinessScore: Number,

        readinessBreakdown: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        liveMarketMeta: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        targetDescription: {
            type: String,
            default: ""
        },

        jdExtractionVersion: {
            type: String,
            default: ""
        },

        jdDetails: {
            requiredSkills: { type: [String], default: [] },
            preferredSkills: { type: [String], default: [] },
            experienceRequirements: { type: [String], default: [] },
            educationRequirements: { type: [String], default: [] },
            importantKeywords: { type: [String], default: [] },
            unverifiableRequirements: { type: [String], default: [] },
            vacancyFit: { type: mongoose.Schema.Types.Mixed, default: null }
        },

        matchedSkills: {
            type: [String],
            default: []
        },

        matchedOptionalSkills: {
            type: [String],
            default: []
        },

        missingOptionalSkills: {
            type: [String],
            default: []
        },

        scoreFormulaExplanation: {
            type: String,
            default: ""
        },

        missingSkills: [String],

        aiFeedback: {
            summary: String,
            strengths: [String],
            weaknesses: [String],
            projectImprovements: [String],
            experienceImprovements: [String],
            atsImprovements: [String],
            missingSkills: [String],
            suggestions: [String],
            careerAdvice: String,
            generatedBy: String,
            validationFlags: [String]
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
                roleId: { type: mongoose.Schema.Types.ObjectId, ref: "JobRole" },
                roleKey: String,
                roleSourceRows: [Number],
                matchPercentage: Number,
                scoreDisplay: String,
                evaluationStatus: String,
                verifiableSkillCount: Number,
                matchedVerifiableCount: Number,
                unverifiableCount: Number,
                needsDataReview: Boolean,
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

resumeSchema.index({ user: 1, createdAt: -1 });

// Privacy guard: reject forbidden PII, raw text, or prompt payloads even if passed dynamically
resumeSchema.pre("validate", function stripForbiddenPrivacyFields() {
    const forbidden = [
        "rawText",
        "resumeText",
        "extractedText",
        "originalPdf",
        "pdfBuffer",
        "email",
        "phone",
        "address",
        "personalProfile",
        "rawExcerpts",
        "sanitizedResumeText",
        "sanitizedDocument",
        "llmPrompt",
        "rawPrompt",
        "fullPrompt",
        "promptMessages"
    ];
    for (const key of forbidden) {
        if (key in this) {
            this.set(key, undefined, { strict: false });
        }
    }
});

module.exports = mongoose.model("Resume", resumeSchema);
