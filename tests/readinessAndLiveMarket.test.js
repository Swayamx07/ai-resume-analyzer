const test = require("node:test");
const assert = require("node:assert/strict");

const analyzeSections = require("../utils/resumeSectionAnalyzer");
const extractSkillsFromText = require("../utils/skillExtractor");
const { calculateResumeReadiness, computeCompositeAtsScore } = require("../utils/resumeQualityScorer");
const {
    buildMarketConsensusRole,
    fetchMarketRoleRequirements,
    stripHtmlTags,
    clearMarketCache
} = require("../utils/liveMarketRoles");
const recommendJobs = require("../utils/recommendJobs");

test("Step 1: General Resume Readiness penalizes missing experience/metrics and rewards impact & context", () => {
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
    assert.ok(shallowReadiness.overallScore < 75, `Shallow resume should score < 75, got ${shallowReadiness.overallScore}`);
    assert.ok(shallowReadiness.improvements.some((i) => i.includes("Experience")));
    assert.ok(shallowReadiness.improvements.some((i) => i.includes("metrics")));

    const compositeShallow = computeCompositeAtsScore({
        verifiedSkillScore: 100,
        evaluationStatus: "PARTIAL_EVALUATION",
        readinessScore: shallowReadiness.overallScore
    });
    assert.ok(compositeShallow.compositeScore < 100, "Composite score must stay below 100 when resume lacks experience/metrics");

    const strongText = [
        "Alex Rivera | dev@example.com | +1-555-0192 | https://github.com/alex",
        "Technical Skills: TypeScript, Node.js, Express.js, PostgreSQL, Redis, Docker, AWS, React, Next.js, Jest, Git, CI/CD",
        "Experience: Software Engineer at Acme Corp (2023 - Present)",
        "- Built distributed Node.js and PostgreSQL APIs serving 50000 users and reduced p95 latency by 38%.",
        "- Deployed Docker microservices on AWS with automated CI/CD pipelines and Jest integration tests.",
        "Projects: Cloud Metrics Pipeline - Implemented Redis caching and React dashboard cutting query load by 3x.",
        "Education: B.Tech in Computer Science"
    ].join("\n");
    const strongSections = analyzeSections(strongText);
    const strongSkills = extractSkillsFromText(strongText);
    const strongReadiness = calculateResumeReadiness({
        resumeText: strongText,
        detectedSkills: strongSkills,
        sectionAnalysis: strongSections,
        recommendedJobs: [{ matchPercentage: 92, verifiableSkillCount: 12 }]
    });

    assert.ok(strongReadiness.overallScore >= 85, `Strong resume expected >= 85, got ${strongReadiness.overallScore}`);
    assert.ok(strongReadiness.overallScore > shallowReadiness.overallScore + 20);
});

test("Step 2: Live Market Consensus strips HTML, builds cross-posting skill threshold, and caches per role", async () => {
    clearMarketCache();
    assert.equal(stripHtmlTags("<p>Hello&nbsp;<strong>Node.js</strong><br/>API</p>"), "Hello Node.js\nAPI");

    const consensus = buildMarketConsensusRole("Backend Developer", [
        { provider: "Remotive", title: "Backend Engineer", company: "A", description: "<ul><li>Node.js</li><li>PostgreSQL</li><li>Docker</li><li>Redis</li></ul>" },
        { provider: "Remotive", title: "Backend Developer", company: "B", description: "<p>Must know Node.js, PostgreSQL, Docker, and Kafka in production.</p>" },
        { provider: "Arbeitnow", title: "Senior Backend Developer", company: "C", description: "<p>Node.js microservices with PostgreSQL, Redis, Kubernetes.</p>" }
    ]);

    assert.ok(consensus);
    assert.ok(consensus.requiredSkills.includes("Node.js"));
    assert.ok(consensus.requiredSkills.includes("PostgreSQL"));
    assert.ok(consensus.requiredSkills.includes("Docker"));
    assert.ok(consensus.requiredSkills.includes("Redis"));
    // Single-posting skill should land in optionalSkills when >=3 postings set threshold=2
    assert.ok(consensus.optionalSkills.includes("Kafka"));
    assert.equal(consensus.sourceMeta.postingsAnalyzed, 3);
    assert.equal(consensus.sourceMeta.consensusThreshold, 2);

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

test("Step 3: recommendJobs avoids letting tiny 2-skill 100% roles outrank richer high-match roles", async () => {
    const roles = [
        {
            _id: "tiny-role",
            roleKey: "tiny-web",
            displayTitle: "Tiny Web Role",
            requiredSkills: ["html", "css"],
            optionalSkills: []
        },
        {
            _id: "rich-role",
            roleKey: "full-stack-developer",
            displayTitle: "Full Stack Developer",
            requiredSkills: ["javascript", "typescript", "react", "node.js", "express.js", "mongodb", "postgresql", "docker", "aws", "git", "rest api", "kubernetes"],
            optionalSkills: []
        }
    ];

    const detected = ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Node.js", "Express.js", "MongoDB", "PostgreSQL", "Docker", "AWS", "Git", "REST API"];
    const recs = await recommendJobs(detected, 6, { roles });
    assert.equal(recs.length, 2);
    assert.equal(recs[0].roleKey, "full-stack-developer", "11/12 (92%) rich role must rank above 2/2 (100%) tiny role");
    assert.equal(recs[1].roleKey, "tiny-web");
});
