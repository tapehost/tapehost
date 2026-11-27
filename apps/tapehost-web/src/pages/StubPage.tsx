import { useQuery } from "@tanstack/react-query";
import { queryStubBatch } from "../api/trpc-stub-client";

type Props = {
	title: string;
	procedures?: string[];
};

export const StubPage = ({ title, procedures = [] }: Props) => {
	const { data, isPending, error } = useQuery({
		queryKey: ["stub-page", title, procedures],
		queryFn: () =>
			procedures.length > 0
				? queryStubBatch(procedures)
				: Promise.resolve([]),
		enabled: procedures.length > 0,
		staleTime: 60_000,
	});

	return (
		<div className="space-y-4">
			<h1 className="text-2xl font-semibold">{title}</h1>
			<p className="text-sm text-zinc-400">
				Stub page — wire real Express handlers in{" "}
				<code className="rounded bg-zinc-800 px-1">tapehost-api</code> per procedure.
			</p>
			{procedures.length > 0 && (
				<div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-sm">
					<div className="mb-2 font-medium text-zinc-300">Procedures (stub)</div>
					<ul className="list-inside list-disc text-zinc-500">
						{procedures.map((p) => (
							<li key={p}>{p}</li>
						))}
					</ul>
					{isPending && <p className="mt-2 text-amber-500">Loading stubs…</p>}
					{error && (
						<p className="mt-2 text-red-400">
							{error instanceof Error ? error.message : "error"}
						</p>
					)}
					{data && (
						<pre className="mt-3 max-h-48 overflow-auto rounded bg-zinc-950 p-2 text-xs text-zinc-400">
							{JSON.stringify(data, null, 2)}
						</pre>
					)}
				</div>
			)}
		</div>
	);
};