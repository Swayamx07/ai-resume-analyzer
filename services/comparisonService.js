const resumeRepository = require("../repositories/resumeRepository");
const { resolveCanonicalSkill, getCanonicalKey } = require("../utils/skillResolver");

function toCanonicalMap(skills = []) {
    const map = new Map();
    for (const s of Array.isArray(skills) ? skills : []) {
        const key = getCanonicalKey(s);
        if (key && !map.has(key)) {
            map.set(key, resolveCanonicalSkill(s) || String(s).trim());
        }
    }
    return map;
}

function summarizeSnapshot(doc) {
    return {
        _id: doc._id,
        fileName: doc.fileName || "Untitled resume",
        role: doc.role || "Unknown Role",
        analysisMode: doc.analysisMode || "role_template",
        roleKey: doc.roleKey || "",
        roleSourceRows: Array.isArray(doc.roleSourceRows) ? doc.roleSourceRows : [],
        legacyRoleInferred: Boolean(doc.legacyRoleInferred),
        matchScore: typeof doc.matchScore === "number" ? doc.matchScore : null,
        scoreDisplay: doc.scoreDisplay || (typeof doc.matchScore === "number" ? `${doc.matchScore}%` : "Requirements need review"),
        evaluationStatus: doc.evaluationStatus || "COMPLETE_EVALUATION",
        structureScore: typeof doc.structureScore === "number" ? doc.structureScore : 0,
        detectedSkills: Array.isArray(doc.detectedSkills) ? doc.detectedSkills : [],
        missingSkills: Array.isArray(doc.missingSkills) ? doc.missingSkills : [],
        createdAt: doc.createdAt
    };
}

/**
 * Compares two persisted resume analysis snapshots belonging to the same user
 * strictly using stored historical scores and provenance (never recalculating old scores).
 */
async function compareUserResumes(userId, baseId, targetId) {
    const [baseDoc, targetDoc] = await Promise.all([
        resumeRepository.findByIdForUser(baseId, userId),
        resumeRepository.findByIdForUser(targetId, userId)
    ]);

    if (!baseDoc || !targetDoc) {
        return null;
    }

    const baseSkills = toCanonicalMap(baseDoc.detectedSkills);
    const targetSkills = toCanonicalMap(targetDoc.detectedSkills);

    const newlyAcquiredSkills = [];
    for (const [key, display] of targetSkills.entries()) {
        if (!baseSkills.has(key)) newlyAcquiredSkills.push(display);
    }

    const removedSkills = [];
    for (const [key, display] of baseSkills.entries()) {
        if (!targetSkills.has(key)) removedSkills.push(display);
    }

    const baseMissing = toCanonicalMap(baseDoc.missingSkills);
    const targetMissing = toCanonicalMap(targetDoc.missingSkills);

    const resolvedMissingSkills = [];
    for (const [key, display] of baseMissing.entries()) {
        if (!targetMissing.has(key)) resolvedMissingSkills.push(display);
    }

    const remainingMissingSkills = Array.from(targetMissing.values());

    const baseScore = typeof baseDoc.matchScore === "number" ? baseDoc.matchScore : null;
    const targetScore = typeof targetDoc.matchScore === "number" ? targetDoc.matchScore : null;
    const scoreDelta = baseScore !== null && targetScore !== null ? targetScore - baseScore : null;

    const baseStructure = typeof baseDoc.structureScore === "number" ? baseDoc.structureScore : 0;
    const targetStructure = typeof targetDoc.structureScore === "number" ? targetDoc.structureScore : 0;

    const baseRoleId = baseDoc.roleKey || String(baseDoc.role || "").toLowerCase().trim();
    const targetRoleId = targetDoc.roleKey || String(targetDoc.role || "").toLowerCase().trim();
    const sameTargetRole = Boolean(baseRoleId && targetRoleId && baseRoleId === targetRoleId);

    return {
        base: summarizeSnapshot(baseDoc),
        target: summarizeSnapshot(targetDoc),
        sameTargetRole,
        scoreDelta,
        structureDelta: targetStructure - baseStructure,
        newlyAcquiredSkills,
        removedSkills,
        resolvedMissingSkills,
        remainingMissingSkills,
        historicalPreservationNotice: sameTargetRole
            ? "Historical scores and provenance are preserved as originally recorded."
            : "Different target roles or descriptions were evaluated; compare score delta alongside target role provenance."
    };
}

module.exports = {
    compareUserResumes
};
