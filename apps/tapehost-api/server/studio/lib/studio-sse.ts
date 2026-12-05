export async function readSseJsonLines(
	body: ReadableStream<Uint8Array> | null,
	onData: (data: Record<string, unknown>) => void,
) {
	if (!body) throw new Error("No response body");
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) {
			if (!line.startsWith("data: ")) continue;
			try {
				onData(JSON.parse(line.slice(6)) as Record<string, unknown>);
			} catch {
				/* partial */
			}
		}
	}
}