import { createOpenAI } from "@ai-sdk/openai";

export const openRouterEnabled = () =>
	Boolean(process.env.OPENROUTER_API_KEY?.trim());

export const createOpenRouter = () =>
	createOpenAI({
		apiKey: process.env.OPENROUTER_API_KEY,
		baseURL: "https://openrouter.ai/api/v1",
		headers: {
			"HTTP-Referer":
				process.env.TAPEHOST_PUBLIC_URL ?? "http://127.0.0.1:3001",
			"X-Title": "Tapehost Studio",
		},
	});