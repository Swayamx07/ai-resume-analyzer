const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");
const { normalizeTitleForGrouping } = require("../utils/jobRoleNormalizer");
const { evaluateRequirementAudit } = require("../utils/skillResolver");

function deriveCatalogueRoleMeta(role) {
    const reqSkills = Array.isArray(role.requiredSkills) ? role.requiredSkills : [];
    const audit = evaluateRequirementAudit(reqSkills);
    const hasRequirements = reqSkills.length > 0;

    // Re-evaluate against active taxonomy so catalogue availability stays honest even before a DB re-sync
    const evaluable = hasRequirements ? audit.canReliablyEvaluate : role.canReliablyEvaluate !== false;
    const concreteSkills = hasRequirements ? audit.verifiableSkills : [];
    const genericItems = hasRequirements
        ? audit.unverifiableRequirements
        : (Array.isArray(role.unverifiableRequirements) ? role.unverifiableRequirements : []);

    const verifiableCount = concreteSkills.length;
    const extractableCount = audit.extractableSkills.length;
    const unverifiableCount = genericItems.length;

    let dataStatus = "Benchmark unavailable";
    let dataAvailabilityDetail = "Insufficient concrete technical requirements to calculate a reliable skill match.";

    if (evaluable && extractableCount > 0) {
        if (unverifiableCount > 0) {
            dataStatus = "Partial role data";
            dataAvailabilityDetail = `${verifiableCount} matchable skill(s); ${unverifiableCount} broad trait(s) excluded from skill ratio.`;
        } else {
            dataStatus = "Skills available";
            dataAvailabilityDetail = `${verifiableCount} concrete skill requirement(s) available for role matching.`;
        }
    }

    return {
        _id: role._id,
        roleKey: role.roleKey,
        title: role.displayTitle || role.title,
        displayTitle: role.displayTitle || role.title,
        sourceRows: role.sourceRows || [],
        skillCount: reqSkills.length,
        verifiableSkillCount: evaluable ? verifiableCount : 0,
        extractableSkillCount: extractableCount,
        unverifiableCount,
        previewSkills: (concreteSkills.length > 0 ? concreteSkills : reqSkills).slice(0, 5),
        needsDataReview: Boolean(audit.needsDataReview || role.needsDataReview),
        canReliablyEvaluate: evaluable,
        dataStatus,
        dataAvailabilityDetail,
        hasRichRequirements: evaluable && extractableCount >= 4,
        benchmarkUnavailable: !evaluable
    };
}

function formatAndSortCatalogueRoles(roles = []) {
    return roles
        .map(deriveCatalogueRoleMeta)
        .sort((a, b) => a.displayTitle.localeCompare(b.displayTitle));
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
    deriveCatalogueRoleMeta,
    findByKey,
    resolveTargetRole
};
