import { NextResponse } from "next/server";

export async function POST() {
	return NextResponse.json(
		{ success: false, error: "Firecrawl scraping disabled" },
		{ status: 501 },
	);
}