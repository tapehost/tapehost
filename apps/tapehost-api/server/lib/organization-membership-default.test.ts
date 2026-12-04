import { describe, expect, it } from "vitest";
import {
	type DefaultMembershipCandidate,
	pickDefaultMembershipOrganizationId,
} from "./organization-membership-default";

const d = (iso: string) => new Date(iso);

describe("pickDefaultMembershipOrganizationId", () => {
	const base: DefaultMembershipCandidate[] = [
		{
			organizationId: "leave-me",
			organizationCreatedAt: d("2024-01-01"),
			ownedByUser: true,
		},
		{
			organizationId: "owned-newer",
			organizationCreatedAt: d("2024-06-01"),
			ownedByUser: true,
		},
		{
			organizationId: "owned-older",
			organizationCreatedAt: d("2024-03-01"),
			ownedByUser: true,
		},
		{
			organizationId: "member-only",
			organizationCreatedAt: d("2025-01-01"),
			ownedByUser: false,
		},
	];

	it("excludes the leaving organization", () => {
		expect(
			pickDefaultMembershipOrganizationId(base, "leave-me", true),
		).toBe("owned-newer");
	});

	it("prefers owned orgs for non-owner leave when preferOwned is true", () => {
		expect(
			pickDefaultMembershipOrganizationId(base, "owned-newer", true),
		).toBe("owned-older");
	});

	it("can pick any membership when not preferring owned only", () => {
		const solo = [
			{
				organizationId: "a",
				organizationCreatedAt: d("2024-01-01"),
				ownedByUser: false,
			},
			{
				organizationId: "b",
				organizationCreatedAt: d("2024-02-01"),
				ownedByUser: false,
			},
		];
		expect(pickDefaultMembershipOrganizationId(solo, "a", false)).toBe("b");
	});

	it("tie-breaks by organization id", () => {
		const tied = [
			{
				organizationId: "z-org",
				organizationCreatedAt: d("2024-01-01"),
				ownedByUser: true,
			},
			{
				organizationId: "a-org",
				organizationCreatedAt: d("2024-01-01"),
				ownedByUser: true,
			},
		];
		expect(pickDefaultMembershipOrganizationId(tied, "other", true)).toBe(
			"a-org",
		);
	});

	it("returns null when no candidates remain", () => {
		expect(
			pickDefaultMembershipOrganizationId(
				[
					{
						organizationId: "only",
						organizationCreatedAt: d("2024-01-01"),
						ownedByUser: true,
					},
				],
				"only",
				true,
			),
		).toBeNull();
	});
});