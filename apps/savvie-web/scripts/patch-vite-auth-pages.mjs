/**
 * Re-applies Vite-only auth page fixes after `sync:savvie` (SSR props → client hooks).
 * Idempotent string replacements on pages-next/index.tsx and register.tsx.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pages = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "pages-next");

const patchIndex = () => {
	const file = path.join(pages, "index.tsx");
	let text = fs.readFileSync(file, "utf8");
	if (text.includes("useIsCloud")) return;

	text = text.replace(
		/import \{[\s\S]*?\} from "@savvie\/server";\n/,
		"",
	);
	text = text.replace(
		/import \{ generateServerSideHelper \} from "@\/utils\/create-server-helpers";\n/,
		"",
	);
	if (!text.includes("use-is-cloud")) {
		text = text.replace(
			'import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";',
			'import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";\nimport { useIsCloud } from "@/src/hooks/use-is-cloud";',
		);
	}
	text = text.replace(
		/interface Props \{[\s\S]*?\}\nexport default function Home\(\{ IS_CLOUD, enforceSSO \}: Props\)/,
		"export default function Home()",
	);
	text = text.replace(
		/const router = useRouter\(\);\n\tconst \{ config: whitelabeling \}/,
		`const router = useRouter();\n\tconst IS_CLOUD = useIsCloud();\n\tconst { data: enforceSSO = false } = api.sso.enforceSSO.useQuery();\n\tconst { config: whitelabeling }`,
	);
	fs.writeFileSync(file, text);
};

const patchRegister = () => {
	const file = path.join(pages, "register.tsx");
	let text = fs.readFileSync(file, "utf8");
	if (text.includes("RegisterLayout")) return;

	text = text.replace(/^import \{ IS_CLOUD \} from "@savvie\/server";\n\n/m, "");
	text = text.replace(
		/import \{ generateServerSideHelper \} from "@\/utils\/create-server-helpers";\n/,
		"",
	);
	text = text.replace(
		'import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";',
		'import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";\nimport { useIsCloud } from "@/src/hooks/use-is-cloud";',
	);
	text = text.replace(
		/interface Props \{[\s\S]*?\}\n\nconst Register = \(\{ isCloud \}: Props\) => \{/,
		"const Register = () => {\n\tconst isCloud = useIsCloud();",
	);
	text = text.replace(
		/Register\.getLayout = \(page: ReactElement\) => \{[\s\S]*?\};\n?$/,
		`const RegisterLayout = ({ children }: { children: ReactElement }) => {
	const isCloud = useIsCloud();
	return (
		<OnboardingLayout leftPanel={isCloud ? <SignupShowcase /> : undefined}>
			{children}
		</OnboardingLayout>
	);
};

Register.getLayout = (page: ReactElement) => <RegisterLayout>{page}</RegisterLayout>;
`,
	);
	fs.writeFileSync(file, text);
};

patchIndex();
patchRegister();
console.log("Patched Vite auth pages (index, register)");