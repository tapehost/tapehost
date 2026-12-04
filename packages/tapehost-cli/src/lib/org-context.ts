import {
  loadCliSession,
  loadProjectLink,
  resolveApiUrlFromEnvOrFile,
  resolveWebUrlFromEnvOrFile,
  type CliSession,
} from "./config";
import { NotSignedInError } from "./cli-auth";
import { createTapehostClient, type TapehostClient } from "./trpc";

export const ORG_ARGS = {
  org: {
    type: "string" as const,
    description:
      "Organization slug override. Project commands default to .tapehost/project.json then starred org; account commands (e.g. operator) ignore the link file unless this is set",
    required: false,
  },
};

export type TapehostContext = {
  client: TapehostClient;
  apiUrl: string;
  apiKey: string;
  webUrl: string;
  orgSlug: string;
  organizationId: string;
};

export type ResolveOrgSlugOptions = {
  /** When false, ignore `.tapehost/project.json` (account commands use API default org). */
  useProjectLink?: boolean;
};

export function resolveOrgSlugFromArgs(
  args: { org?: unknown },
  cwd = process.cwd(),
  options: ResolveOrgSlugOptions = {},
): string | undefined {
  const fromArg = typeof args.org === "string" ? args.org.trim() : "";
  if (fromArg) {
    return fromArg;
  }
  const fromEnv = process.env.TAPEHOST_ORG?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (options.useProjectLink === false) {
    return undefined;
  }
  const fromLink = loadProjectLink(cwd)?.orgSlug?.trim();
  return fromLink || undefined;
}

/** Org for deploy/link and other project-directory commands (includes `.tapehost/project.json`). */
export function resolveOrgSlugForProjectCommands(
  args: { org?: unknown },
  cwd = process.cwd(),
): string | undefined {
  return resolveOrgSlugFromArgs(args, cwd);
}

/** Org for account-level commands (default org on the API; ignores stale link files). */
export function resolveOrgSlugForAccountCommands(
  args: { org?: unknown },
  cwd = process.cwd(),
): string | undefined {
  return resolveOrgSlugFromArgs(args, cwd, { useProjectLink: false });
}

function orgSlugKey(org: { id: string; slug: string | null | undefined }) {
  return org.slug?.trim() || org.id;
}

function slugMatches(
  requested: string,
  org: { id: string; slug: string | null | undefined },
) {
  const key = orgSlugKey(org);
  return (
    requested === key || requested === org.slug?.trim() || requested === org.id
  );
}

async function resolveActiveOrg(
  client: TapehostClient,
  requestedSlug: string | undefined,
): Promise<{ orgSlug: string; organizationId: string }> {
  const org = await client.organization.active.query();
  if (!org) {
    throw new Error(
      requestedSlug
        ? `You are not a member of organization "${requestedSlug}", or it does not exist.`
        : "No organization for this account. Join or create an organization in the dashboard, or star a default org.",
    );
  }
  const orgSlug = orgSlugKey(org);
  if (requestedSlug && !slugMatches(requestedSlug, org)) {
    throw new Error(
      `You are not a member of organization "${requestedSlug}" (resolved: "${orgSlug}").`,
    );
  }
  return { orgSlug, organizationId: org.id };
}

function resolveSession(): CliSession {
  const envKey = process.env.TAPEHOST_API_KEY?.trim();
  if (envKey) {
    const session = loadCliSession();
    return {
      apiUrl: resolveApiUrlFromEnvOrFile(session),
      webUrl: resolveWebUrlFromEnvOrFile(session),
      apiKey: envKey,
    };
  }
  const session = loadCliSession();
  if (!session) {
    throw new NotSignedInError();
  }
  return {
    ...session,
    apiUrl: resolveApiUrlFromEnvOrFile(session),
    webUrl: resolveWebUrlFromEnvOrFile(session),
  };
}

export async function resolveDefaultTapehostContext(): Promise<TapehostContext> {
  return resolveTapehostContext({ orgSlug: undefined });
}

export async function resolveTapehostContext(input: {
  orgSlug?: string;
}): Promise<TapehostContext> {
  const session = resolveSession();
  const requestedSlug = input.orgSlug?.trim();
  const baseClient = createTapehostClient({
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
  });

  let orgSlug: string;
  let organizationId: string;

  if (requestedSlug) {
    const organizations = await baseClient.organization.all.query();
    const match = organizations.find((org) => slugMatches(requestedSlug, org));
    if (!match) {
      throw new Error(
        `You are not a member of organization "${requestedSlug}", or it does not exist. Run \`tapehost orgs list\`, then retry with \`--org <slug>\`.`,
      );
    }
    orgSlug = orgSlugKey(match);
    organizationId = match.id;
  } else {
    ({ orgSlug, organizationId } = await resolveActiveOrg(baseClient, undefined));
  }

  const client = createTapehostClient({
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
    orgSlug,
  });

  return {
    client,
    apiUrl: session.apiUrl,
    apiKey: session.apiKey,
    webUrl: session.webUrl,
    orgSlug,
    organizationId,
  };
}

export async function assertLinkedProjectInOrg(
  client: TapehostClient,
  projectId: string,
  expectedOrgSlug: string,
) {
  const project = await client.project.one.query({ projectId });
  const org = await client.organization.active.query();
  if (!org) {
    return;
  }
  const projectOrgId =
    (project as { organizationId?: string }).organizationId?.trim() || org.id;
  if (projectOrgId !== org.id) {
    const slug = orgSlugKey(org);
    throw new Error(
      `Linked project does not belong to organization "${expectedOrgSlug}" (active: "${slug}"). Run \`tapehost link --org ${slug}\` or switch org.`,
    );
  }
}