#!/usr/bin/env node
/** Copy voice/voiceover.mp3 → public/voiceover.mp3 for Remotion staticFile(). */
import { copyFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const adRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(adRoot, "voice", "voiceover.mp3");
const dest = join(adRoot, "public", "voiceover.mp3");

if (!existsSync(source)) {
	throw new Error(`Voiceover source missing: ${source}`);
}
copyFileSync(source, dest);
console.log(`[sync-voiceover] ${source} → ${dest}`);