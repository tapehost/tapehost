import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadCliSession, resolveApiUrlFromEnvOrFile } from "../lib/config";
import { shortAddress, userFullName } from "../lib/cli-labels";
import { NotSignedInError, reportNotSignedIn } from "../lib/cli-auth";
import { handleRequestError } from "../lib/cli-request-error";
import { createTapehostClient, hasAuthCredentials } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";

export const whoamiCommand = defineCommand({
  meta: { name: "whoami", description: "Show authenticated account" },
  async run() {
    p.intro("Account");

    if (!hasAuthCredentials()) {
      reportNotSignedIn();
      return;
    }

    const session = loadCliSession();
    const apiUrl = resolveApiUrlFromEnvOrFile(session);
    try {
      const apiKey = process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
      if (!apiKey?.trim()) {
        throw new NotSignedInError();
      }
      const client = createTapehostClient({ apiUrl, apiKey });
      const profile = await withSpinner("Fetching account…", () =>
        client.user.get.query(),
      );
      if (!profile?.user) {
        reportNotSignedIn();
        return;
      }
      const user = profile.user;
      const name = userFullName(user);
      if (name) {
        p.log.message(`Name: ${name}`);
      }
      const email = user.email?.trim();
      p.log.message(`User: ${email || "Signed in"}`);
      const wallet = shortAddress(user.primaryWalletAddress);
      if (wallet) {
        p.log.message(`Wallet: ${wallet}`);
      }
      p.outro("");
    } catch (error) {
      if (error instanceof NotSignedInError) {
        reportNotSignedIn();
        return;
      }
      if (handleRequestError(error, apiUrl)) {
        return;
      }
      p.log.message("Not signed in.");
      p.log.info(
        error instanceof Error
          ? error.message
          : "Credentials are invalid or expired. Run `tapehost login`.",
      );
      p.outro("");
    }
  },
});
