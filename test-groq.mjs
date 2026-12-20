import "dotenv/config";

const apiKey = process.env.GROQ_API_KEY;
const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

if (!apiKey) {
    console.error("FAILED: GROQ_API_KEY not found in .env");
    process.exit(1);
}

async function testGroq() {
    try {
        console.log("Testing Groq API...");
        console.log("Model:", model);

        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model,
                temperature: 0,
                messages: [{ role: "user", content: "Reply with exactly: GROQ_OK" }]
            })
        });

        const payload = await response.json();
        if (!response.ok) {
            throw new Error(payload?.error?.message || `HTTP ${response.status}`);
        }

        console.log("\nSUCCESS: Groq API is working!");
        console.log("Response:", payload?.choices?.[0]?.message?.content);
    } catch (error) {
        console.error("\nFAILED: Groq API test unsuccessful.");
        console.error("Reason:", error.message);
        process.exitCode = 1;
    }
}

testGroq();
