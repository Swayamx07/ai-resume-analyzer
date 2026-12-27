const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");
const { normalizeTitleForGrouping } = require("../utils/jobRoleNormalizer");

function getCatalogueTier(role) {
    if (role.canReliablyEvaluate === false) return 2;
    const count = Number(role.verifiableSkillCount) || 0;
    return count >= 4 ? 0 : 1;
}

function formatAndSortCatalogueRoles(roles = []) {
    return roles
        .map((r) => {
            const verifiableCount = Number(r.verifiableSkillCount) || 0;
            const evaluable = r.canReliablyEvaluate !== false;
            return {
                _id: r._id,
                roleKey: r.roleKey,
                title: r.displayTitle || r.title,
                displayTitle: r.displayTitle || r.title,
                sourceRows: r.sourceRows || [],
                skillCount: Array.isArray(r.requiredSkills) ? r.requiredSkills.length : 0,
                verifiableSkillCount: verifiableCount,
                unverifiableCount: Array.isArray(r.unverifiableRequirements) ? r.unverifiableRequirements.length : 0,
                needsDataReview: Boolean(r.needsDataReview),
                canReliablyEvaluate: evaluable,
                hasRichRequirements: evaluable && verifiableCount >= 4,
                liveMarketFallbackEligible: !evaluable
            };
        })
        .sort((a, b) => {
            const tierDiff = getCatalogueTier(a) - getCatalogueTier(b);
            if (tierDiff !== 0) return tierDiff;
            return a.displayTitle.localeCompare(b.displayTitle);
        });
}

async function listRolesForCatalogue() {
    const roles = await JobRole.find()
        .select(
            "roleKey title displayTitle sourceRows requiredSkills verifiableSkillCount unverifiableRequirements needsDataReview canReliablyEvaluate"
        )
        .sort({ displayTitle: 1, title: 1 })
        .lean();

    return formatAndSortCatalogueRoles(roles);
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
    formatAndSortCatalogueRoles,
    findByKey,
    resolveTargetRole
};
