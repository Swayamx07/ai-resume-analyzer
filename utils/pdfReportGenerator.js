/**
 * Pure-JavaScript multi-page PDF 1.4 report builder (zero external dependencies).
 * Generates deterministic, downloadable per-user ATS analysis reports in memory.
 */

function toAsciiSafe(text) {
    return String(text || "")
        .replace(/[^\x20-\x7E]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function escapePdfText(text) {
    return text
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");
}

function wrapLine(text, maxChars = 86) {
    const clean = toAsciiSafe(text);
    if (!clean) return [""];
    const words = clean.split(" ");
    const lines = [];
    let current = "";
    for (const word of words) {
        if (!current) {
            current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
            current += " " + word;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines;
}

function buildMultiPagePdfBuffer(reportLines) {
    const LINES_PER_PAGE = 46;
    const pages = [];
    for (let i = 0; i < reportLines.length; i += LINES_PER_PAGE) {
        pages.push(reportLines.slice(i, i + LINES_PER_PAGE));
    }
    if (pages.length === 0) pages.push([{ text: "ATS Resume Analysis Report", bold: true }]);

    // Objects: 1=Catalog, 2=Pages, 3=Font Regular, 4=Font Bold, then pairs of (Page, Content)
    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        null, // Pages placeholder
        "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n"
    ];

    const kidRefs = [];
    let nextObjId = 5;

    pages.forEach((pageEntries, pageIdx) => {
        const pageObjId = nextObjId++;
        const contentObjId = nextObjId++;
        kidRefs.push(`${pageObjId} 0 R`);

        const ops = ["BT", "50 755 Td"];
        let y = 755;
        for (const entry of pageEntries) {
            const fontRef = entry.bold ? "/F2" : "/F1";
            const fontSize = entry.heading ? 13 : 10;
            const leading = entry.heading ? 18 : 14;
            ops.push(`${fontRef} ${fontSize} Tf`);
            ops.push(`(${escapePdfText(entry.text)}) Tj`);
            ops.push(`0 -${leading} Td`);
            y -= leading;
        }
        ops.push(`0 -${Math.max(12, y - 36)} Td`);
        ops.push(`/F1 8 Tf`);
        ops.push(`(Page ${pageIdx + 1} of ${pages.length} - Resume Analyzer Report) Tj`);
        ops.push("ET");

        const stream = ops.join("\n");
        objects.push(
            `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObjId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`
        );
        objects.push(
            `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream\nendobj\n`
        );
    });

    objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(" ")}] /Count ${pages.length} >>\nendobj\n`;

    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "ascii"));
        pdf += obj;
    }

    const xrefStart = Buffer.byteLength(pdf, "ascii");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

    return Buffer.from(pdf, "ascii");
}

function generateResumePdfReport(resumeDoc) {
    const lines = [];
    const pushHeading = (text) => {
        lines.push({ text: "", bold: false });
        lines.push({ text: toAsciiSafe(text), bold: true, heading: true });
    };
    const pushText = (text, bold = false) => {
        for (const chunk of wrapLine(text, 84)) {
            lines.push({ text: chunk, bold });
        }
    };
    const pushBulletList = (label, items) => {
        const list = Array.isArray(items) && items.length > 0 ? items : ["None"];
        pushText(`${label}: ${list.join(", ")}`);
    };

    lines.push({ text: "ATS Resume Analysis Report", bold: true, heading: true });
    pushText(`Generated: ${new Date().toISOString()}`);
    pushText(`Resume File: ${resumeDoc.fileName || "Unknown file"}`);
    pushText(`Analyzed At: ${resumeDoc.createdAt ? new Date(resumeDoc.createdAt).toISOString() : "N/A"}`);

    pushHeading("Target Evaluation Profile");
    const modeLabelMap = {
        job_description: "Custom Job Description",
        general_audit: "General Resume Readiness Audit (No JD)",
        live_market: "Live Market Consensus Profile",
        role_template: "Consolidated Role Catalogue"
    };
    pushText(`Mode: ${modeLabelMap[resumeDoc.analysisMode] || "Consolidated Role Catalogue"}`);
    pushText(`Target Role / Title: ${resumeDoc.role || "N/A"}`);
    if (resumeDoc.roleKey) pushText(`Role Key: ${resumeDoc.roleKey}`);
    if (Array.isArray(resumeDoc.roleSourceRows) && resumeDoc.roleSourceRows.length > 0) {
        pushText(`CSV Source Rows: ${resumeDoc.roleSourceRows.join(", ")}`);
    }
    if (resumeDoc.liveMarketMeta && resumeDoc.liveMarketMeta.postingsAnalyzed > 0) {
        pushText(
            `Live Market Sources: ${(resumeDoc.liveMarketMeta.providers || []).join(", ")} (${resumeDoc.liveMarketMeta.postingsAnalyzed} postings analyzed)`
        );
    }
    if (resumeDoc.targetDescription) {
        pushText(`Target Job Description Excerpt: ${resumeDoc.targetDescription.slice(0, 600)}`);
    }

    pushHeading("Deterministic ATS Dimensions & Privacy");
    const isReviewOnly =
        resumeDoc.evaluationStatus === "NEEDS_REVIEW" ||
        resumeDoc.canReliablyEvaluate === false ||
        resumeDoc.matchScore === null ||
        resumeDoc.matchScore === undefined;
    const scoreText = resumeDoc.scoreDisplay || (!isReviewOnly ? `${resumeDoc.matchScore}%` : "Benchmark unavailable");
    if (resumeDoc.analysisMode === "general_audit") {
        pushText("Role Match Score: N/A (General Career Readiness Audit)", true);
    } else {
        pushText(`Role Match Score: ${scoreText}`, true);
    }
    if (typeof resumeDoc.resumeQualityScore === "number") {
        pushText(`Resume Quality Score: ${resumeDoc.resumeQualityScore}/100`);
    }
    if (typeof resumeDoc.evidenceStrengthScore === "number") {
        pushText(`Evidence Strength Score: ${resumeDoc.evidenceStrengthScore}/100`);
    }
    if (typeof resumeDoc.generalReadinessScore === "number") {
        pushText(`General Career Readiness: ${resumeDoc.generalReadinessScore}/100`);
    }
    if (typeof resumeDoc.compositeScore === "number") {
        pushText(`Combined Assessment Score: ${resumeDoc.compositeScore}/100`);
        if (resumeDoc.compositeFormula) pushText(`Combined Formula: ${resumeDoc.compositeFormula}`);
    }
    pushText(`Evaluation Status: ${resumeDoc.evaluationStatus || "COMPLETE_EVALUATION"}`);
    if (resumeDoc.scoreFormulaExplanation) {
        pushText(`Calculation: ${resumeDoc.scoreFormulaExplanation}`);
    }
    pushText(`Resume Structure Completeness: ${resumeDoc.structureScore ?? 0}%`);

    if (resumeDoc.readinessBreakdown && resumeDoc.readinessBreakdown.breakdown) {
        const rb = resumeDoc.readinessBreakdown.breakdown;
        pushText(
            `Readiness Pillars: Structure ${rb.structureAndContact ?? 0}/25, Impact ${rb.quantifiableImpact ?? 0}/25, ` +
            `Tech Proof ${rb.technicalDepthAndEvidence ?? 0}/30, Role Fit ${rb.marketFit ?? 0}/20`
        );
    }

    if (resumeDoc.evaluationStatus === "PARTIAL_EVALUATION" || resumeDoc.evaluationStatus === "NEEDS_REVIEW") {
        pushText("Evaluation Limitation: Broad or unverified role requirements are excluded from numeric skill ratios and never fabricated.", true);
    }
    pushText("Disclaimer: Independent local assessment only; not an official score issued by employer ATS software.");

    pushHeading("Skill Classification (Detected vs Evidence-Backed)");
    pushBulletList("Detected Skills (Keyword/Context Matches)", resumeDoc.detectedSkills);
    if (Array.isArray(resumeDoc.evidenceBackedSkills) && resumeDoc.evidenceBackedSkills.length > 0) {
        pushBulletList("Evidence-Backed Skills (Supported in Projects/Work)", resumeDoc.evidenceBackedSkills);
    }
    if (Array.isArray(resumeDoc.listedOnlySkills) && resumeDoc.listedOnlySkills.length > 0) {
        pushBulletList("Skills Listed Without Project Context", resumeDoc.listedOnlySkills);
    }
    pushText("Independently Verified Skills: None (no external credential/assessment validation active).");
    pushBulletList("Matched Role Requirements", resumeDoc.matchedSkills);
    pushBulletList("Missing Concrete Role Requirements", resumeDoc.missingSkills);
    if (Array.isArray(resumeDoc.matchedOptionalSkills) && resumeDoc.matchedOptionalSkills.length > 0) {
        pushBulletList("Matched Preferred Skills", resumeDoc.matchedOptionalSkills);
    }
    if (Array.isArray(resumeDoc.unverifiableRequirements) && resumeDoc.unverifiableRequirements.length > 0) {
        pushBulletList("Broad Requirements Excluded from Skill Ratio", resumeDoc.unverifiableRequirements);
    }

    const aiSourceLabel = resumeDoc.aiProvider === "groq" && resumeDoc.aiProcessingStatus === "groq_success"
        ? `Groq AI Coaching (${resumeDoc.aiModel || "configured model"})`
        : "Local Deterministic Coaching";
    pushHeading(aiSourceLabel);
    if (resumeDoc.aiFeedback && resumeDoc.aiFeedback.summary) {
        pushText(`Summary: ${resumeDoc.aiFeedback.summary}`);
        pushBulletList("Technical Strengths", resumeDoc.aiFeedback.strengths);
        if (Array.isArray(resumeDoc.aiFeedback.weaknesses) && resumeDoc.aiFeedback.weaknesses.length > 0) {
            pushBulletList("Weaknesses", resumeDoc.aiFeedback.weaknesses);
        }
        if (Array.isArray(resumeDoc.aiFeedback.projectImprovements) && resumeDoc.aiFeedback.projectImprovements.length > 0) {
            pushBulletList("Project Improvements", resumeDoc.aiFeedback.projectImprovements);
        }
        if (Array.isArray(resumeDoc.aiFeedback.experienceImprovements) && resumeDoc.aiFeedback.experienceImprovements.length > 0) {
            pushBulletList("Experience Improvements", resumeDoc.aiFeedback.experienceImprovements);
        }
        if (Array.isArray(resumeDoc.aiFeedback.atsImprovements) && resumeDoc.aiFeedback.atsImprovements.length > 0) {
            pushBulletList("ATS Improvements", resumeDoc.aiFeedback.atsImprovements);
        }
        pushBulletList("Actionable Recommendations", resumeDoc.aiFeedback.suggestions);
        if (resumeDoc.aiFeedback.careerAdvice) {
            pushText(`Career Advice: ${resumeDoc.aiFeedback.careerAdvice}`);
        }
    } else {
        pushText("Coaching summary unavailable for this historical snapshot; deterministic ATS scores and gaps remain valid.");
    }

    pushHeading("Top Role Recommendations");
    const recs = Array.isArray(resumeDoc.recommendedJobs) ? resumeDoc.recommendedJobs.slice(0, 5) : [];
    if (recs.length === 0) {
        pushText("No role recommendations recorded.");
    } else {
        for (const r of recs) {
            pushText(`- ${r.title || r.role}: ${r.scoreDisplay || `${r.matchPercentage}%`}`);
        }
    }

    return buildMultiPagePdfBuffer(lines);
}

module.exports = {
    generateResumePdfReport
};
