import { NextResponse } from "next/server";

export async function POST() {
	return NextResponse.json(
		{
			success: false,
			error: "URL search is disabled (Firecrawl removed). Describe your site as text instead.",
		},
		{ status: 501 },
	);
}