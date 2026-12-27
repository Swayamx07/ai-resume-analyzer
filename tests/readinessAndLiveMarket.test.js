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
    assert.ok(strongReadiness.signals.provenSkills.includes("Node.js"));
    assert.ok(strongReadiness.signals.provenSkills.includes("PostgreSQL"));
    assert.ok(strongReadiness.signals.listedOnlySkills.length < strongSkills.length);
    assert.ok(strongReadiness.signals.estimatedExperienceYears >= 1);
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

test("Step 4: Live Job Listings falls back cleanly from strict AND queries and ranks by candidate skill overlap", async () => {
    const resumeRepository = require("../repositories/resumeRepository");
    const jobService = require("../services/jobService");

    const { highSignal } = jobService.selectSearchSkills([
        "C",
        "R",
        "Operating Systems",
        "REST API",
        "JavaScript",
        "React",
        "Node.js",
        "Docker"
    ]);
    assert.equal(highSignal[0], "JavaScript");
    assert.ok(!highSignal.includes("C"));
    assert.ok(!highSignal.includes("Operating Systems"));

    const originalFindLatest = resumeRepository.findLatestSkillsByUserId;
    const origId = process.env.ADZUNA_ID;
    const origKey = process.env.ADZUNA_KEY;

    try {
        process.env.ADZUNA_ID = "test-id";
        process.env.ADZUNA_KEY = "test-key";

        // 1. Empty skills -> 200 { jobs: [] } without touching provider
        resumeRepository.findLatestSkillsByUserId = async () => [];
        let calls = 0;
        const emptyRes = await jobService.fetchExternalJobsForUser("user-1", {
            httpGet: async () => {
                calls++;
                return { data: { results: [] } };
            },
            recommendRoles: async () => []
        });
        assert.deepEqual(emptyRes, { status: 200, body: { jobs: [] } });
        assert.equal(calls, 0);

        // 2. Strict `what` yields 0 -> falls back to role/what_or and ranks best skill match first
        resumeRepository.findLatestSkillsByUserId = async () => [
            "C",
            "Operating Systems",
            "REST API",
            "JavaScript",
            "React",
            "Node.js",
            "Docker"
        ];
        const queriesMade = [];
        const outcome = await jobService.fetchExternalJobsForUser("user-1", {
            recommendRoles: async () => [
                {
                    role: "Full Stack Developer",
                    matchedSkills: ["React", "Node.js", "JavaScript"]
                }
            ],
            httpGet: async (url, config) => {
                queriesMade.push({ url, params: config?.params || {} });
                // First strict 2-skill query returns empty
                if (config?.params?.what === "React Node.js") {
                    return { data: { results: [] } };
                }
                // Role-title query returns 2 postings with different skill overlap (lower match first)
                if (config?.params?.what === "Full Stack Developer") {
                    return {
                        data: {
                            results: [
                                {
                                    title: "General Support Specialist",
                                    company: { display_name: "Alpha" },
                                    location: { display_name: "Bengaluru" },
                                    redirect_url: "https://example.com/job/low",
                                    description: "<p>Customer coordination and spreadsheets.</p>"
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
        assert.equal(outcome.body.jobs[0].link, "https://example.com/job/high", "Higher skill overlap posting must rank first");
        assert.ok(queriesMade.some((q) => q.params.what === "React Node.js"));
        assert.ok(queriesMade.some((q) => q.params.what === "Full Stack Developer"));
        assert.ok(queriesMade.some((q) => typeof q.params.what_or === "string" && q.params.what_or.includes("React")));
        assert.ok(queriesMade.every((q) => !("where" in q.params)), "Should not over-constrain /in/ endpoint with where param");

        // 3. All Adzuna queries empty (200) -> falls back to Remotive
        const remotiveOutcome = await jobService.fetchExternalJobsForUser("user-1", {
            recommendRoles: async () => [],
            httpGet: async (url) => {
                if (url.includes("adzuna.com")) {
                    return { data: { results: [] } };
                }
                if (url.includes("remotive.com")) {
                    return {
                        data: {
                            jobs: [
                                {
                                    title: "Remote Node.js Developer",
                                    company_name: "RemoteCo",
                                    candidate_required_location: "Anywhere",
                                    url: "https://remotive.com/jobs/123",
                                    description: "<p>JavaScript Node.js Docker</p>"
                                }
                            ]
                        }
                    };
                }
                return { data: {} };
            }
        });
        assert.equal(remotiveOutcome.status, 200);
        assert.equal(remotiveOutcome.body.jobs.length, 1);
        assert.equal(remotiveOutcome.body.jobs[0].title, "Remote Node.js Developer");

        // 4. Upstream HTTP failure on primary attempt bubbles so controller returns 502
        await assert.rejects(
            () => jobService.fetchExternalJobsForUser("user-1", {
                recommendRoles: async () => [],
                httpGet: async () => {
                    const err = new Error("Unauthorized");
                    err.response = { status: 401 };
                    throw err;
                }
            }),
            /Unauthorized/
        );

        // 5. Missing Adzuna credentials -> 503
        delete process.env.ADZUNA_ID;
        delete process.env.ADZUNA_KEY;
        const missingCreds = await jobService.fetchExternalJobsForUser("user-1", { recommendRoles: async () => [] });
        assert.equal(missingCreds.status, 503);
    } finally {
        resumeRepository.findLatestSkillsByUserId = originalFindLatest;
        if (origId === undefined) delete process.env.ADZUNA_ID;
        else process.env.ADZUNA_ID = origId;
        if (origKey === undefined) delete process.env.ADZUNA_KEY;
        else process.env.ADZUNA_KEY = origKey;
    }
});
