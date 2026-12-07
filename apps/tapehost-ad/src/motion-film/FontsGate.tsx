import type { ReactNode } from "react";

/** Tapehost ad uses system UI fonts; motion-film FontsGate is a no-op passthrough. */
export const FontsGate = ({ children }: { children: ReactNode }) => <>{children}</>;

export const measure = (
	text: string,
	size: number,
	_weight: number,
	_family: string,
	tracking = 0,
) => text.length * size * 0.52 + tracking * size * text.length;
