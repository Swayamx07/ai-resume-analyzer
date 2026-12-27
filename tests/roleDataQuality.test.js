const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const csv = require("csvtojson");

const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const { consolidateCsvJobRoles } = require("../utils/jobRoleNormalizer");
const { getCanonicalKey } = require("../utils/skillResolver");

test("P1-04: CSV consolidates cleanly and priority roles preserve review flags while matching verified concrete skills", async () => {
    const rows = await csv().fromFile(path.join(__dirname, "../IT_Job_Roles_Skills.csv"));
    const { records } = consolidateCsvJobRoles(rows);
    assert.strictEqual(records.length, 351);

    const byKey = new Map(records.map((r) => [r.roleKey, r]));

    // 1. Back End Developer must stay NEEDS_REVIEW with zero fabricated skills
    const backend = byKey.get("back-end-developer");
    assert(backend);
    assert.strictEqual(backend.canReliablyEvaluate, false);
    assert.strictEqual(backend.needsDataReview, true);
    const beScore = calculateScore(["Node.js", "Express.js", "MongoDB"], backend);
    assert.strictEqual(beScore.evaluationStatus, "NEEDS_REVIEW");
    assert.strictEqual(beScore.matchScore, null);

    // 2. Java Developer extracts and scores Maven, JUnit, J2EE
    const javaResume = "Skills: Java, Spring, Hibernate, J2EE, SQL, REST API, JUnit, Maven, Git, Jenkins, Microservices";
    const javaSkills = extractSkillsFromText(javaResume);
    for (const expected of ["Java", "Maven", "JUnit", "J2EE"]) {
        assert(javaSkills.includes(expected), `Expected ${expected} extracted for Java resume`);
    }
    const javaScore = calculateScore(javaSkills, byKey.get("java-developer"));
    assert.strictEqual(javaScore.evaluationStatus, "PARTIAL_EVALUATION");
    assert.strictEqual(javaScore.matchScore, 100);

    // 3. Machine Learning Engineer equates Natural Language Processing <-> NLP & extracts Computer Vision
    assert.strictEqual(getCanonicalKey("Natural Language Processing"), "nlp");
    const mlResume = "Skills: Python, Machine Learning, TensorFlow, Keras, PyTorch, Deep Learning, Natural Language Processing, Computer Vision, Data Science";
    const mlSkills = extractSkillsFromText(mlResume);
    assert(mlSkills.includes("NLP"), "Natural Language Processing should extract as canonical NLP");
    assert(mlSkills.includes("Computer Vision"));
    const mlScore = calculateScore(mlSkills, byKey.get("machine-learning-engineer"));
    assert.strictEqual(mlScore.evaluationStatus, "PARTIAL_EVALUATION");
    assert.strictEqual(mlScore.matchScore, 100);

    // 4. Data Analyst & Data Scientist extract ETL, Statistics, Hadoop, Spark
    const dsResume = "Skills: Python, R, Machine Learning, Data Science, Statistics, SQL, Hadoop, Spark, Data Wrangling, Excel, Power BI, Tableau, ETL";
    const dsSkills = extractSkillsFromText(dsResume);
    for (const expected of ["ETL", "Statistics", "Hadoop", "Spark", "Data Science", "Data Wrangling"]) {
        assert(dsSkills.includes(expected), `Expected ${expected} extracted`);
    }
    assert.strictEqual(calculateScore(dsSkills, byKey.get("data-analyst")).matchScore, 100);
    assert.strictEqual(calculateScore(dsSkills, byKey.get("data-scientist")).matchScore, 100);

    // 5. DevOps Engineer extracts Ansible
    const devopsResume = "Skills: Docker, Kubernetes, CI/CD, AWS, Azure, Linux, Terraform, Ansible, Jenkins, Git, Python";
    const devopsSkills = extractSkillsFromText(devopsResume);
    assert(devopsSkills.includes("Ansible"));
    assert.strictEqual(calculateScore(devopsSkills, byKey.get("devops-engineer")).matchScore, 100);

    // 6. Catalogue sorts rich evaluable roles (>= 4 skills) ahead of thin (< 4 skills) and review-only roles
    const { formatAndSortCatalogueRoles } = require("../repositories/jobRoleRepository");
    const sorted = formatAndSortCatalogueRoles([
        { roleKey: "back-end-developer", displayTitle: "Back End Developer", canReliablyEvaluate: false, verifiableSkillCount: 0, requiredSkills: ["databases"] },
        { roleKey: "tiny-role", displayTitle: "Alpha Tiny Role", canReliablyEvaluate: true, verifiableSkillCount: 2, requiredSkills: ["git", "sql"] },
        { roleKey: "java-developer", displayTitle: "Java Developer", canReliablyEvaluate: true, verifiableSkillCount: 10, requiredSkills: new Array(10).fill("java") }
    ]);
    assert.strictEqual(sorted[0].roleKey, "java-developer");
    assert.strictEqual(sorted[1].roleKey, "tiny-role");
    assert.strictEqual(sorted[2].roleKey, "back-end-developer");
    assert.strictEqual(sorted[0].hasRichRequirements, true);
    assert.strictEqual(sorted[1].hasRichRequirements, false);
    assert.strictEqual(sorted[2].liveMarketFallbackEligible, true);
});
