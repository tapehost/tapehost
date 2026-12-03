import { generateObject } from "ai";
import { z } from "zod";
import { studioModel } from "../config.js";
import type { FileManifest } from "../types/file-manifest.js";
import { createOpenRouter } from "./openrouter.js";

const searchPlanSchema = z.object({
	editType: z
		.enum([
			"UPDATE_COMPONENT",
			"ADD_FEATURE",
			"FIX_ISSUE",
			"UPDATE_STYLE",
			"REFACTOR",
			"ADD_DEPENDENCY",
			"REMOVE_ELEMENT",
		])
		.describe("The type of edit being requested"),
	reasoning: z.string().describe("Explanation of the search strategy"),
	searchTerms: z
		.array(z.string())
		.describe(
			"Specific text to search for (case-insensitive). Be VERY specific - exact button text, class names, etc.",
		),
	regexPatterns: z
		.array(z.string())
		.optional()
		.describe("Regex patterns for finding code structures"),
	fileTypesToSearch: z
		.array(z.string())
		.default([".jsx", ".tsx", ".js", ".ts"])
		.describe("File extensions to search"),
	expectedMatches: z
		.number()
		.min(1)
		.max(10)
		.default(1)
		.describe("Expected number of matches (helps validate search worked)"),
	fallbackSearch: z
		.object({
			terms: z.array(z.string()),
			patterns: z.array(z.string()).optional(),
		})
		.optional()
		.describe("Backup search if primary fails"),
});

/** Asks the model for a search plan that locates the code an edit request refers to. */
export const planEditSearch = async (prompt: string, manifest: FileManifest) => {
	const fileSummary = Object.entries(manifest.files)
		.filter(([path]) => path.includes(".") && !path.match(/\/\d+$/))
		.map(([path, info]) => {
			const componentName =
				info.componentInfo?.name || path.split("/").pop();
			const childComponents =
				info.componentInfo?.childComponents?.join(", ") || "none";
			return `- ${path} (${componentName}, renders: ${childComponents})`;
		})
		.join("\n");

	if (!fileSummary) throw new Error("No valid files found in manifest");

	const result = await generateObject({
		model: createOpenRouter()(studioModel),
		schema: searchPlanSchema,
		messages: [
			{
				role: "system",
				content: `You are an expert at planning code searches. Your job is to create a search strategy to find the exact code that needs to be edited.

DO NOT GUESS which files to edit. Instead, provide specific search terms that will locate the code.

SEARCH STRATEGY RULES:
1. For text changes (e.g., "change 'Start Deploying' to 'Go Now'"):
   - Search for the EXACT text: "Start Deploying"

2. For style changes (e.g., "make header black"):
   - Search for component names: "Header", "<header"
   - Search for class names: "header", "navbar"
   - Search for className attributes containing relevant words

3. For removing elements (e.g., "remove the deploy button"):
   - Search for the button text or aria-label
   - Search for relevant IDs or data-testids

4. For navigation/header issues:
   - Search for: "navigation", "nav", "Header", "navbar"
   - Look for Link components or href attributes

5. Be SPECIFIC:
   - Use exact capitalization for user-visible text
   - Include multiple search terms for redundancy
   - Add regex patterns for structural searches

Current project structure for context:
${fileSummary}`,
			},
			{
				role: "user",
				content: `User request: "${prompt}"

Create a search plan to find the exact code that needs to be modified. Include specific search terms and patterns.`,
			},
		],
	});

	return result.object;
};
