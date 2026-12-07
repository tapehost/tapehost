#!/usr/bin/env node
/**
 * motion-film clock: ffprobe duration + transcript lines → clock.json, vo/*.json, script.json, src/clock.ts
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const adRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const mp3 = join(adRoot, "voice", "voiceover.mp3");
const transcriptPath = join(adRoot, "transcript.md");

const duration = Number(
	execSync(
		`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${mp3}"`,
		{ encoding: "utf8" },
	).trim(),
);

const lines = [
	{
		id: "V1",
		scene: "hook",
		text: `The web shouldn't depend entirely on a handful of companies deciding what gets hosted, where it lives, and whether it stays online. DeWeb offers an alternative. And Tapehost is building the developer tools and infrastructure to make building on this new web as easy as...`,
	},
	{
		id: "V2",
		scene: "title-beat",
		text: "Tapehost. Deploy. Let's take a look.",
	},
	{
		id: "V3",
		scene: "sign-in-deploy",
		text: "Here's a Vite website I've built locally. To get started, I'll simply sign in with Google, make sure my operator is sufficiently funded, and deploy my project.",
	},
	{
		id: "V4",
		scene: "mainnet-live",
		text: "And after a short while, we're LIVE on mainnet! We can open our dedicated browser and see the website running on DeWeb.",
	},
	{
		id: "V5",
		scene: "github-auto",
		text: "But deploying manually isn't something you'll need to do every time you make an update. Simply connect your GitHub repository, and Tapehost will automatically deploy your changes whenever you push new commits.",
	},
	{
		id: "V6",
		scene: "cli",
		text: "Prefer working from the terminal? We've got you covered with the Tapehost CLI. You can manage your projects and deployments entirely from your terminal, without needing to open the web dashboard.",
	},
	{
		id: "V7",
		scene: "team",
		text: "Building with a team? You can invite collaborators to work together on projects and manage deployments.",
	},
	{
		id: "V8",
		scene: "ai-studio",
		text: "And if you aren't a developer, there's AI Studio. You can build and launch websites directly from AI Studio, without writing a single line of code.",
	},
	{
		id: "V9",
		scene: "audience",
		text: "Whether you're an experienced developer, working with a team, or a vibecoder, Tapehost gives you the tools to build and deploy on DeWeb.",
	},
	{
		id: "V10",
		scene: "roadmap",
		text: "And we're just getting started. We're continuously expanding our developer tooling and infrastructure to make building on DeWeb easier.",
	},
	{
		id: "V11",
		scene: "testnet",
		text: "We've built dedicated testnet infrastructure, allowing you to deploy and test your websites without spending real money. You can experiment, iterate, and verify your deployments before taking them live on mainnet.",
	},
	{
		id: "V12",
		scene: "vite",
		text: "We're also expanding our framework support, starting with Vite, one of the most popular frontend build tools, with deployment options for both testnet and mainnet on X Layer.",
	},
	{ id: "V13", scene: "teaser", text: "And there's a lot more to come." },
	{
		id: "V14",
		scene: "cta",
		text: "Build and deploy on DeWeb with Tapehost. Get started at tapehost.com.",
	},
];

const fps = 30;
const wordCounts = lines.map((l) => l.text.split(/\s+/).filter(Boolean).length);
const totalWords = wordCounts.reduce((a, b) => a + b, 0);
let t = 0;
const timed = lines.map((line, i) => {
	const sec = (wordCounts[i] / totalWords) * duration;
	const start = t;
	const end = i === lines.length - 1 ? duration : t + sec;
	t = end;
	return { ...line, startSec: +start.toFixed(3), endSec: +end.toFixed(3) };
});

function wordsForLine(text, lineDuration) {
	const parts = text.split(/\s+/).filter(Boolean);
	const wsum = parts.length;
	let local = 0;
	return parts.map((w) => {
		const frac = 1 / wsum;
		const start = local;
		local += frac;
		return { w, start: +(start * lineDuration).toFixed(4), end: +(local * lineDuration).toFixed(4) };
	});
}

const voDir = join(adRoot, "vo", "film");
mkdirSync(voDir, { recursive: true });
for (const line of timed) {
	const lineDur = line.endSec - line.startSec;
	writeFileSync(
		join(voDir, `${line.id}.json`),
		`${JSON.stringify({ text: line.text, words: wordsForLine(line.text, lineDur) }, null, "\t")}\n`,
	);
}

const cues = {};
for (const line of timed) {
	cues[line.scene] = [line.startSec, line.endSec];
}
cues.signoff = timed[timed.length - 1].startSec;
cues.audioFile = "voiceover.mp3";

const clock = {
	fps,
	seconds: +duration.toFixed(3),
	width: 1920,
	height: 1080,
	vo: timed.map((l) => ({ id: l.id, at: l.startSec })),
	cues,
	meta: {
		alignmentMethod: "scene-proportional-by-word-count",
		voiceSource: "voice/voiceover.mp3",
		transcript: "transcript.md",
	},
};

writeFileSync(join(adRoot, "src", "clock.json"), `${JSON.stringify(clock, null, "\t")}\n`);

writeFileSync(
	join(adRoot, "vo", "script.json"),
	`${JSON.stringify(
		{
			voiceId: "ifeoma-elevenlabs-export",
			modelId: "eleven_multilingual_v2",
			lines: lines.map((l) => ({ id: l.id, text: l.text, direction: "[bold, warm, product demo]" })),
		},
		null,
		"\t",
	)}\n`,
);

const imports = lines.map((l) => `import ${l.id} from '../vo/film/${l.id}.json';`).join("\n");
const lineMap = lines.map((l) => `\t${l.id},`).join("\n");
const clockTs = `/* Generated by scripts/sync-motion-film-clock.mjs — motion-film-build clock.ts convention */
import clock from './clock.json';
${imports}

type Word = { w: string; start: number; end: number };
type Line = { text: string; words: Word[] };
type VoEntry = { id: string; at?: number; beat?: number; alignWord?: number };

const LINES: Record<string, Line> = {
${lineMap}
};

export const FPS = clock.fps;
export const SECONDS = clock.seconds;
export const DURATION = Math.round(clock.seconds * clock.fps);
export const WIDTH = clock.width;
export const HEIGHT = clock.height;
export const cue = clock.cues;
const grid = clock as { bpm?: number; beatOffset?: number };
export const beat = (b: number) => (grid.beatOffset ?? 0) + (b * 60) / (grid.bpm ?? 120);

const start = (e: VoEntry, words: Word[]) => {
	const anchor = e.beat !== undefined ? beat(e.beat) : (e.at ?? 0);
	return e.alignWord !== undefined ? anchor - words[e.alignWord].start : anchor;
};

export const VO = (clock.vo as VoEntry[]).map((e) => {
	const line = LINES[e.id];
	if (!line) throw new Error(\`clock.json lists \${e.id}; missing vo/film/\${e.id}.json\`);
	const s = start(e, line.words);
	return {
		id: e.id,
		text: line.text,
		words: line.words.map((w) => ({ w: w.w, start: s + w.start, end: s + w.end })),
	};
});

export const wordAt = (line: number, word: number) => VO[line].words[word].start;

export type SceneCueId = Exclude<keyof typeof cue, "signoff" | "audioFile">;

export function activeSceneAt(t: number): { id: SceneCueId; start: number; end: number; progress: number } {
	const entries = Object.entries(cue).filter(
		([k, v]) => k !== "signoff" && k !== "audioFile" && Array.isArray(v),
	) as [SceneCueId, [number, number]][];
	const hit =
		entries.find(([, range]) => t >= range[0] && t < range[1]) ?? entries[entries.length - 1];
	const [id, [startSec, endSec]] = hit;
	const span = endSec - startSec;
	return { id, start: startSec, end: endSec, progress: span > 0 ? (t - startSec) / span : 1 };
}
`;

writeFileSync(join(adRoot, "src", "clock.ts"), clockTs);
console.log(
	`[sync-motion-film-clock] ${duration.toFixed(3)}s, ${lines.length} VO lines (transcript: ${transcriptPath})`,
);