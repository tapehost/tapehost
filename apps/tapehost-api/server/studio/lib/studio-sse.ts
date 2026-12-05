export async function readSseJsonLines(
	body: ReadableStream<Uint8Array> | null,
	onData: (data: Record<string, unknown>) => void | Promise<void>,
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
			const data = JSON.parse(line.slice(6)) as Record<string, unknown>;
			// Awaited so the stream is only reported finished after every event is handled, and handler errors propagate.
			await onData(data);
		}
	}
}