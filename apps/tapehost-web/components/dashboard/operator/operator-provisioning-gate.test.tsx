import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OperatorProvisioningScreen } from "./operator-provisioning-screen";

describe("OperatorProvisioningScreen", () => {
	it("shows provisioning copy", () => {
		render(
			<OperatorProvisioningScreen
				busy
				errorMessage={null}
				supportReference={null}
				onRetry={() => undefined}
			/>,
		);
		expect(
			screen.getByText(/Preparing your publishing wallet/i),
		).toBeInTheDocument();
		expect(
			screen.getByText(/personal publishing wallet is being set up/i),
		).toBeInTheDocument();
	});

	it("shows retry on error", () => {
		const onRetry = vi.fn();
		render(
			<OperatorProvisioningScreen
				busy={false}
				errorMessage="Encryption is not configured"
				supportReference="op-abcdef0123"
				onRetry={onRetry}
			/>,
		);
		expect(screen.getByText(/Try again/i)).toBeInTheDocument();
		expect(screen.getByText(/op-abcdef0123/)).toBeInTheDocument();
	});
});