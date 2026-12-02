import * as p from "@clack/prompts";

export type TableColumn<T> = {
	key: keyof T & string;
	label: string;
	width?: number;
};

function cellText(value: unknown): string {
	if (value == null) {
		return "";
	}
	return String(value);
}

function truncate(text: string, width: number): string {
	if (text.length <= width) {
		return text.padEnd(width, " ");
	}
	if (width <= 1) {
		return text.slice(0, width);
	}
	return `${text.slice(0, width - 1)}…`;
}

export function printTable<T extends Record<string, string | number>>(
	columns: TableColumn<T>[],
	rows: T[],
) {
	if (rows.length === 0) {
		return;
	}
	const widths = columns.map((col) => {
		const header = col.label.length;
		const data = rows.reduce(
			(max, row) => Math.max(max, cellText(row[col.key]).length),
			0,
		);
		return col.width ?? Math.min(40, Math.max(header, data));
	});
	const headerLine = columns
		.map((col, i) => truncate(col.label, widths[i]!))
		.join("  ");
	const rule = widths.map((w) => "─".repeat(w)).join("──");
	p.log.message(headerLine);
	p.log.message(rule);
	for (const row of rows) {
		const line = columns
			.map((col, i) => truncate(cellText(row[col.key]), widths[i]!))
			.join("  ");
		p.log.message(line);
	}
}