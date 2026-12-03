import { createOpenAI } from "@ai-sdk/openai";

export const createOpenRouter = () =>
	createOpenAI({
		apiKey: process.env.OPENROUTER_API_KEY,
		baseURL: "https://openrouter.ai/api/v1",
		headers: { "X-Title": "Tapehost" },
	});
