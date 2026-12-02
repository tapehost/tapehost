import { NextResponse } from "next/server";

export async function POST() {
	return NextResponse.json(
		{ success: false, error: "Brand extraction (Firecrawl) disabled" },
		{ status: 501 },
	);
}