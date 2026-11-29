import { APIError } from "better-auth/api";
import { verifyMessage } from "viem";

export const assertSiweSignatureValid = async ({
	address,
	message,
	signature,
}: {
	address: `0x${string}`;
	message: string;
	signature: string;
}) => {
	let valid = false;
	try {
		valid = await verifyMessage({
			address,
			message,
			signature: signature as `0x${string}`,
		});
	} catch {
		valid = false;
	}
	if (!valid) {
		throw new APIError("UNAUTHORIZED", {
			message: "Invalid signature",
		});
	}
};
