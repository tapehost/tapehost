type FontOptions = {
	subsets?: string[];
	weight?: string[];
	style?: string[];
	display?: string;
};

const fontFamily = (name: string) => () => ({
	style: { fontFamily: `${name}, ui-sans-serif, system-ui, sans-serif` },
	className: `font-${name.toLowerCase()}`,
});

export const Inter = fontFamily("Inter");
export const Fraunces = fontFamily("Fraunces");