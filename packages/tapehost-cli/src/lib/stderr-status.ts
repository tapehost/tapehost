const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

/** Spinner on stderr only — stdout stays free for build logs. */
export function createStderrStatus(initialLabel: string) {
	let label = initialLabel;
	let frame = 0;
	let timer: ReturnType<typeof setInterval> | null = null;
	let active = false;

	const draw = () => {
		if (!active) {
			return;
		}
		const glyph = FRAMES[frame % FRAMES.length];
		frame += 1;
		process.stderr.write(`\r\x1b[K${glyph} ${label}`);
	};

	return {
		start() {
			if (active) {
				return;
			}
			active = true;
			draw();
			timer = setInterval(draw, 80);
		},
		setLabel(next: string) {
			label = next;
		},
		/** Call immediately before writing a log line to stdout. */
		beforeLogLine() {
			if (!active) {
				return;
			}
			process.stderr.write("\r\x1b[K");
		},
		/** Redraw spinner on the line after a log line (bottom of output). */
		afterLogLine() {
			if (!active) {
				return;
			}
			draw();
		},
		stop(finalMessage?: string) {
			active = false;
			if (timer) {
				clearInterval(timer);
				timer = null;
			}
			if (finalMessage) {
				process.stderr.write(`\r\x1b[K${finalMessage}\n`);
			} else {
				process.stderr.write("\r\x1b[K");
			}
		},
	};
}