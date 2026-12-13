const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");
const { normalizeTitleForGrouping } = require("../utils/jobRoleNormalizer");

async function listRolesForCatalogue() {
    const roles = await JobRole.find()
        .select(
            "roleKey title displayTitle sourceRows requiredSkills verifiableSkillCount unverifiableRequirements needsDataReview canReliablyEvaluate"
        )
        .sort({ displayTitle: 1, title: 1 })
        .lean();

    return roles.map((r) => ({
        _id: r._id,
        roleKey: r.roleKey,
        title: r.displayTitle || r.title,
        displayTitle: r.displayTitle || r.title,
        sourceRows: r.sourceRows || [],
        skillCount: Array.isArray(r.requiredSkills) ? r.requiredSkills.length : 0,
        verifiableSkillCount: r.verifiableSkillCount || 0,
        unverifiableCount: Array.isArray(r.unverifiableRequirements) ? r.unverifiableRequirements.length : 0,
        needsDataReview: Boolean(r.needsDataReview),
        canReliablyEvaluate: r.canReliablyEvaluate !== false
    }));
}

async function findByKey(roleKey) {
    return JobRole.findOne({ roleKey }).lean();
}

async function resolveTargetRole({ roleId, roleKey, role }) {
    if (roleId && mongoose.Types.ObjectId.isValid(roleId)) {
        const selectedRole = await JobRole.findById(roleId).lean();
        if (selectedRole) {
            return { selectedRole, roleResolutionMethod: "direct_id", legacyRoleInferred: false };
        }
    }

    if (roleKey && typeof roleKey === "string" && roleKey.trim()) {
        const selectedRole = await JobRole.findOne({ roleKey: roleKey.trim() }).lean();
        if (selectedRole) {
            return { selectedRole, roleResolutionMethod: "direct_key", legacyRoleInferred: false };
        }
    }

    if (role && typeof role === "string" && role.trim()) {
        const trimmedRole = role.trim();
        const normalizedLookup = normalizeTitleForGrouping(trimmedRole);
        const selectedRole = await JobRole.findOne({
            $or: [
                { normalizedTitle: normalizedLookup },
                { displayTitle: trimmedRole },
                { title: trimmedRole },
                { sourceTitles: trimmedRole }
            ]
        }).lean();
        if (selectedRole) {
            return { selectedRole, roleResolutionMethod: "inferred_from_legacy_title", legacyRoleInferred: true };
        }
    }

    return null;
}

module.exports = {
    listRolesForCatalogue,
    findByKey,
    resolveTargetRole
};
