import { getAddress, isAddress } from "viem";

export const normalizeWalletAddress = (value: string): `0x${string}` => {
	if (!isAddress(value)) {
		throw new Error("Invalid EVM address");
	}
	return getAddress(value);
};

export const normalizeWalletAddressLower = (value: string): string =>
	normalizeWalletAddress(value).toLowerCase();