import * as p from "@clack/prompts";
import open from "open";
import { defineCommand } from "citty";
import {
  browserLocalUrl,
  resolveApiUrlFromEnvOrFile,
  resolveLoginApiUrl,
  resolveLoginWebUrl,
  resolveWebUrlFromEnvOrFile,
  saveCliSession,
} from "../lib/config";
import {
  createDeviceSession,
  pollUntilDeviceComplete,
} from "../lib/device-auth";
import { handleRequestError } from "../lib/cli-request-error";
import { userFullName } from "../lib/cli-labels";
import { createTapehostClient } from "../lib/trpc";

export const loginCommand = defineCommand({
  meta: { name: "login", description: "Sign in via browser" },
  async run() {
    const apiUrl = resolveLoginApiUrl();
    const webUrl = resolveLoginWebUrl(apiUrl);
    p.intro("Tapehost login");
    let device;
    try {
      device = await createDeviceSession(apiUrl);
    } catch (error) {
      if (handleRequestError(error, apiUrl)) {
        return;
      }
      throw error;
    }
    const authUrl = browserLocalUrl(
      device.pollUrl.startsWith("http")
        ? device.pollUrl
        : `${webUrl}${device.pollUrl.startsWith("/") ? device.pollUrl : `/${device.pollUrl}`}`,
    );
    p.log.info(
      `Sign in in the browser (opening ${authUrl}). If it does not open, paste that URL into a browser.`,
    );
    await open(authUrl).catch(() => undefined);
    const spinner = p.spinner();
    spinner.start("Waiting for authorization…");
    const result = await pollUntilDeviceComplete(device.code, apiUrl);
    if (result.status === "expired") {
      spinner.stop("Login expired");
      p.cancel("Code expired — run `tapehost login` again.");
      process.exit(1);
    }
    if (result.status !== "completed") {
      spinner.stop("Login failed");
      p.cancel("Authorization failed.");
      process.exit(1);
    }

    const sessionBase = {
      apiUrl: result.apiUrl,
      webUrl: browserLocalUrl(result.webUrl || webUrl),
      apiKey: result.apiKey,
    };
    const completedApiUrl = resolveApiUrlFromEnvOrFile(sessionBase);
    const completedWebUrl = resolveWebUrlFromEnvOrFile(sessionBase);
    saveCliSession({
      apiUrl: completedApiUrl,
      webUrl: completedWebUrl,
      apiKey: result.apiKey,
    });

    const client = createTapehostClient({
      apiUrl: completedApiUrl,
      apiKey: result.apiKey,
    });
    const profile = await client.user.get.query();
    spinner.stop("Logged in");
    const user = profile?.user;
    const name = user ? userFullName(user) : null;
    if (name) {
      p.log.message(`Name: ${name}`);
    }
    const email = user?.email?.trim();
    if (email) {
      p.log.message(`User: ${email}`);
    }
    p.outro("");
  },
});
