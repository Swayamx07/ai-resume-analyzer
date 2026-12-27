const test = require("node:test");
const assert = require("node:assert/strict");

const analyzeSections = require("../utils/resumeSectionAnalyzer");
const extractSkillsFromText = require("../utils/skillExtractor");
const { classifySkillsWithEvidence } = require("../utils/skillClassification");
const {
    calculateResumeReadiness,
    computeCompositeAtsScore,
    buildScoreExplanation
} = require("../utils/resumeQualityScorer");
const {
    buildMarketConsensusRole,
    buildNoLiveDataMeta,
    fetchMarketRoleRequirements,
    stripHtmlTags,
    clearMarketCache
} = require("../utils/liveMarketRoles");
const recommendJobs = require("../utils/recommendJobs");

test("Step 1: Separated scoring dimensions distinguish shallow lists, project-rich freshers, and experienced profiles fairly", () => {
    const shallowText = "Email: dev@example.com\nSkills: HTML, CSS, JavaScript, Git, React, Node.js, MongoDB";
    const shallowSections = analyzeSections(shallowText);
    const shallowSkills = extractSkillsFromText(shallowText);
    const shallowReadiness = calculateResumeReadiness({
        resumeText: shallowText,
        detectedSkills: shallowSkills,
        sectionAnalysis: shallowSections,
        recommendedJobs: [{ matchPercentage: 100, verifiableSkillCount: 4 }]
    });

    assert.equal(shallowSections.sections.experience, false);
    assert.ok(shallowReadiness.evidenceStrengthScore <= 25, `Keyword-only resume evidence must stay low, got ${shallowReadiness.evidenceStrengthScore}`);
    assert.ok(shallowReadiness.generalReadinessScore < 65, `Shallow resume readiness must stay < 65, got ${shallowReadiness.generalReadinessScore}`);
    assert.equal(shallowReadiness.skillClassification.independentlyVerifiedCount, 0);
    assert.deepEqual(shallowReadiness.skillClassification.independentlyVerifiedSkills, []);

    const compositeShallow = computeCompositeAtsScore({
        roleMatchScore: 100,
        evaluationStatus: "PARTIAL_EVALUATION",
        resumeQualityScore: shallowReadiness.resumeQualityScore,
        evidenceStrengthScore: shallowReadiness.evidenceStrengthScore,
        generalReadinessScore: shallowReadiness.generalReadinessScore
    });
    assert.ok(compositeShallow.compositeScore < 85, "Shallow keyword resume must never score 100 even with 100% keyword match");
    assert.ok(compositeShallow.formula.includes("Independent assessment only"));

    // Project-rich fresher (no full-time role, 2 solid projects + 3-month internship) evaluates fairly
    const fresherText = [
        "Priya Nair | priya@example.com | +91-9876501234 | https://github.com/priya",
        "Technical Skills: JavaScript, TypeScript, React, Node.js, PostgreSQL, Docker, Git",
        "Experience:\nBackend Intern, FinTech Lab (May 2024 - Jul 2024)\n- Engineered Node.js and PostgreSQL REST APIs reducing p95 latency by 32%.",
        "Projects:\n1. Realtime Queue Monitor\n- Built React dashboard with Docker and TypeScript supporting 500+ concurrent sessions.\n2. Campus Auth Gateway\n- Implemented JWT login workflows tested across 40+ unit checks.",
        "Education: B.Tech in Computer Science (2021 - 2025)"
    ].join("\n");
    const fresherSections = analyzeSections(fresherText);
    const fresherSkills = extractSkillsFromText(fresherText);
    const fresherReadinessA = calculateResumeReadiness({
        resumeText: fresherText,
        detectedSkills: fresherSkills,
        sectionAnalysis: fresherSections,
        recommendedJobs: [{ matchPercentage: 85, verifiableSkillCount: 8 }]
    });
    const fresherReadinessB = calculateResumeReadiness({
        resumeText: fresherText,
        detectedSkills: fresherSkills,
        sectionAnalysis: fresherSections,
        recommendedJobs: [{ matchPercentage: 85, verifiableSkillCount: 8 }]
    });

    // Deterministic reproducibility
    assert.deepEqual(fresherReadinessA, fresherReadinessB);
    assert.ok(fresherReadinessA.resumeQualityScore >= 75, `Strong fresher quality expected >= 75, got ${fresherReadinessA.resumeQualityScore}`);
    assert.ok(fresherReadinessA.evidenceStrengthScore >= 70, `Project-backed fresher evidence expected >= 70, got ${fresherReadinessA.evidenceStrengthScore}`);
    assert.ok(fresherReadinessA.generalReadinessScore > shallowReadiness.generalReadinessScore + 25);

    const explanation = buildScoreExplanation({
        analysisMode: "role_template",
        roleTitle: "Backend Developer",
        roleMatchResult: { matchScore: 80, matchedSkills: ["Node.js", "PostgreSQL"], missingSkills: ["Redis"] },
        readiness: fresherReadinessA,
        composite: compositeShallow
    });
    assert.ok(explanation.positiveFactors.length > 0);
    assert.ok(explanation.negativeFactors.some((n) => n.includes("Redis")));
    assert.ok(explanation.disclaimer.includes("not an official score"));
});

test("Skill classification prevents 1-char substring false evidence ('c'/'r' inside English sentences)", () => {
    const resumeText = [
        "Skills: C, R, Go, Node.js, PostgreSQL",
        "Projects:\nCustomer Portal\n- Built backend microservices using Node.js and PostgreSQL serving requests reliably."
    ].join("\n");
    const sections = analyzeSections(resumeText);
    const classification = classifySkillsWithEvidence(resumeText, ["C", "R", "Go", "Node.js", "PostgreSQL"], sections);

    assert.ok(classification.evidenceBackedSkills.includes("Node.js"));
    assert.ok(classification.evidenceBackedSkills.includes("PostgreSQL"));
    assert.equal(classification.evidenceBackedSkills.includes("C"), false, "'C' must not match substring inside 'microservices'");
    assert.equal(classification.evidenceBackedSkills.includes("R"), false, "'R' must not match substring inside 'Portal'/'requests'");
    assert.equal(classification.evidenceBackedSkills.includes("Go"), false);
    assert.deepEqual(classification.independentlyVerifiedSkills, []);
});

test("Step 2: Live Market Consensus distinguishes Live market data vs No live data and caches per role", async () => {
    clearMarketCache();
    assert.equal(stripHtmlTags("<p>Hello&nbsp;<strong>Node.js</strong><br/>API</p>"), "Hello Node.js\nAPI");

    const consensus = buildMarketConsensusRole("Backend Developer", [
        { provider: "Remotive", title: "Backend Engineer", company: "A", description: "<ul><li>Node.js</li><li>PostgreSQL</li><li>Docker</li><li>Redis</li></ul>" },
        { provider: "Remotive", title: "Backend Developer", company: "B", description: "<p>Must know Node.js, PostgreSQL, Docker, and Kafka in production.</p>" },
        { provider: "Arbeitnow", title: "Senior Backend Developer", company: "C", description: "<p>Node.js microservices with PostgreSQL, Redis, Kubernetes.</p>" }
    ]);

    assert.ok(consensus);
    assert.equal(consensus.sourceMeta.status, "live_market_data");
    assert.equal(consensus.sourceMeta.dataLabel, "Live market data");
    assert.ok(consensus.sourceMeta.retrievedAt);
    assert.ok(consensus.requiredSkills.includes("Node.js"));
    assert.ok(consensus.optionalSkills.includes("Kafka"));

    const noData = buildNoLiveDataMeta("Unavailable");
    assert.equal(noData.status, "no_live_data");
    assert.equal(noData.dataLabel, "No live data");
    assert.equal(noData.postingsAnalyzed, 0);

    let fetchCalls = 0;
    const mockFetcher = async (url) => {
        fetchCalls++;
        if (url.includes("remotive.com")) {
            return {
                ok: true,
                json: async () => ({
                    jobs: [
                        { title: "Backend Developer", company_name: "Alpha", description: "<p>Node.js PostgreSQL Docker Redis REST API</p>" },
                        { title: "Backend Developer", company_name: "Beta", description: "<p>Node.js PostgreSQL Docker TypeScript AWS</p>" },
                        { title: "Backend Developer", company_name: "Gamma", description: "<p>Node.js PostgreSQL Redis Linux CI/CD</p>" }
                    ]
                })
            };
        }
        return { ok: true, json: async () => ({ data: [] }) };
    };

    const first = await fetchMarketRoleRequirements("Backend Developer", { fetcher: mockFetcher });
    const second = await fetchMarketRoleRequirements("Backend Developer", { fetcher: mockFetcher });
    assert.ok(first && first.requiredSkills.includes("Node.js"));
    assert.equal(second.requiredSkills.length, first.requiredSkills.length);
    assert.equal(fetchCalls, 1, "Second lookup should hit 6h TTL memory cache");
});

test("Step 3: recommendJobs avoids letting tiny 2-skill roles outrank richer matches", async () => {
    const roles = [
        { _id: "tiny-role", roleKey: "tiny-web", displayTitle: "Tiny Web Role", requiredSkills: ["html", "css"], optionalSkills: [] },
        { _id: "rich-role", roleKey: "full-stack-developer", displayTitle: "Full Stack Developer", requiredSkills: ["javascript", "typescript", "react", "node.js", "express.js", "mongodb", "postgresql", "docker", "aws", "git", "rest api", "kubernetes"], optionalSkills: [] }
    ];
    const detected = ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Node.js", "Express.js", "MongoDB", "PostgreSQL", "Docker", "AWS", "Git", "REST API"];
    const recs = await recommendJobs(detected, 6, { roles });
    assert.equal(recs[0].roleKey, "full-stack-developer");
});

test("Step 4: Live Job Listings rejects non-HTTP(S) links, supports fallback, and caches repeated queries", async () => {
    const resumeRepository = require("../repositories/resumeRepository");
    const jobService = require("../services/jobService");
    jobService.clearLiveJobsCache();

    assert.equal(jobService.sanitizeExternalUrl("javascript:alert(1)"), "");
    assert.equal(jobService.sanitizeExternalUrl("https://example.com/job/1"), "https://example.com/job/1");

    const originalFindLatest = resumeRepository.findLatestSkillsByUserId;
    const origId = process.env.ADZUNA_ID;
    const origKey = process.env.ADZUNA_KEY;

    try {
        process.env.ADZUNA_ID = "test-id";
        process.env.ADZUNA_KEY = "test-key";

        resumeRepository.findLatestSkillsByUserId = async () => [];
        let calls = 0;
        const emptyRes = await jobService.fetchExternalJobsForUser("user-1", {
            httpGet: async () => { calls++; return { data: { results: [] } }; },
            recommendRoles: async () => []
        });
        assert.deepEqual(emptyRes, { status: 200, body: { jobs: [] } });
        assert.equal(calls, 0);

        resumeRepository.findLatestSkillsByUserId = async () => ["C", "Operating Systems", "JavaScript", "React", "Node.js", "Docker"];
        const outcome = await jobService.fetchExternalJobsForUser("user-1", {
            recommendRoles: async () => [{ role: "Full Stack Developer", matchedSkills: ["React", "Node.js", "JavaScript"] }],
            httpGet: async (_url, config) => {
                if (config?.params?.what === "React Node.js") return { data: { results: [] } };
                if (config?.params?.what === "Full Stack Developer") {
                    return {
                        data: {
                            results: [
                                {
                                    title: "Support Analyst",
                                    company: { display_name: "Alpha" },
                                    location: { display_name: "Bengaluru" },
                                    redirect_url: "javascript:evil()",
                                    description: "<p>Coordination</p>"
                                },
                                {
                                    title: "React & Node.js Engineer",
                                    company: { display_name: "Beta" },
                                    location: { display_name: "Pune" },
                                    redirect_url: "https://example.com/job/high",
                                    description: "<p>Build React, Node.js, JavaScript, and Docker APIs.</p>"
                                }
                            ]
                        }
                    };
                }
                return { data: { results: [] } };
            }
        });

        assert.equal(outcome.status, 200);
        assert.equal(outcome.body.jobs.length, 2);
        assert.equal(outcome.body.jobs[0].link, "https://example.com/job/high");
        assert.equal(outcome.body.jobs[1].link, "", "Unsafe javascript: URL must be stripped");
        assert.equal(outcome.body.meta.dataLabel, "Live market data");
    } finally {
        resumeRepository.findLatestSkillsByUserId = originalFindLatest;
        if (origId === undefined) delete process.env.ADZUNA_ID; else process.env.ADZUNA_ID = origId;
        if (origKey === undefined) delete process.env.ADZUNA_KEY; else process.env.ADZUNA_KEY = origKey;
    }
});
