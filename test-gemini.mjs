
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";

if (!apiKey) {
    console.error("FAILED: GEMINI_API_KEY not found in .env");
    process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function testGemini() {
    try {
        console.log("Testing Gemini API...");
        console.log("Model:", model);

        const response = await ai.models.generateContent({
            model,
            contents: "Reply with exactly: GEMINI_OK"
        });

        console.log("\nSUCCESS: Gemini API is working!");
        console.log("Response:", response.text);

    } catch (error) {
        console.error("\nFAILED: Gemini API test unsuccessful.");
        console.error("Status:", error.status || "Unknown");
        console.error("Reason:", error.message);
    }
}

testGemini();
