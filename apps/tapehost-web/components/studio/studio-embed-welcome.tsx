import { Logo } from "@/components/shared/logo";

type Props = {
	appName: string;
	logoUrl?: string | null;
	logoLightUrl?: string | null;
};

export function StudioEmbedWelcome({
	appName,
	logoUrl,
	logoLightUrl,
}: Props) {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-6 text-center">
			<Logo
				className="h-14 w-auto max-w-[200px]"
				logoUrl={logoUrl ?? undefined}
				logoLightUrl={logoLightUrl ?? undefined}
			/>
			<div className="max-w-md space-y-2">
				<h2 className="text-lg font-semibold text-foreground">
					Deploy on {appName}
				</h2>
				<p className="text-sm text-muted-foreground leading-relaxed">
					Describe the site or app you want — landing page, portfolio, or
					full product. When you are happy with the build, publish to GitHub
					and ship it on the same pipeline you use for everything else.
				</p>
			</div>
		</div>
	);
}