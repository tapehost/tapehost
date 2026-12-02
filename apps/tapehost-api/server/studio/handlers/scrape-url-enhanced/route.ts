import { NextResponse } from "next/server";

export async function POST() {
	return NextResponse.json(
		{
			success: false,
			error: "URL cloning is disabled (Firecrawl removed). Use a text prompt on /generation.",
		},
		{ status: 501 },
	);
}