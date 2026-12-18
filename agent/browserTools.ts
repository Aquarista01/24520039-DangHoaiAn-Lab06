import { connect } from "./client";
import { z } from "zod/v4";

const url = "http://127.0.0.1:5173/";
async function withBrowser(
  args: string[],
  run: (
    call: (name: string, input?: Record<string, unknown>) => Promise<string>,
  ) => Promise<string>,
) {
  const client = await connect(args);
  try {
    return await run(async (name, input = {}) => {
      const response = await client.callTool({ name, arguments: input });
      const text = z
        .array(z.object({ text: z.string() }))
        .parse(response.content)
        .map((c) => c.text)
        .join("\n");
      if (response.isError)
        throw Error(name + " failed: " + text.slice(0, 500));
      return text;
    });
  } finally {
    await client.close();
  }
}
export function snapshot() {
  return withBrowser(
    [
      "node_modules/@playwright/mcp/cli.js",
      "--headless",
      "--isolated",
      "--browser",
      "chrome",
    ],
    async (call) => {
      await call("browser_navigate", { url });
      await call("browser_wait_for", { textGone: "Loading evidence…" });
      return call("browser_snapshot");
    },
  );
}
export function diagnostics() {
  return withBrowser(
    [
      "node_modules/chrome-devtools-mcp/out/Default/gen/src/bin/chrome-devtools-mcp.js",
      "--headless",
      "--isolated",
      "--no-usage-statistics",
      "--no-performance-crux",
    ],
    async (invoke) => {
      const pageId = Number(
        /(\d+): about:blank/.exec(await invoke("list_pages"))?.[1],
      );
      if (!pageId) throw Error("No isolated page available");
      const call = (name: string, input: Record<string, unknown>) =>
        invoke(name, { pageId, ...input });
      await call("navigate_page", { url, type: "url" });
      await call("wait_for", { text: ["All posts"] });
      const trace = await call("performance_start_trace", {
        reload: true,
        autoStop: true,
      });
      const consoleLog = await call("list_console_messages", {
        types: ["error", "warn", "issue"],
      });
      const requests = await call("list_network_requests", {
        resourceTypes: ["xhr", "fetch", "eventsource"],
      });
      const reqid = /reqid=(\d+).*?\/api\/v2\/posts/i.exec(requests)?.[1];
      const headers = reqid
        ? await call("get_network_request", { reqid: Number(reqid) })
        : "";
      return [
        consoleLog,
        requests,
        headers
          .split("\n")
          .filter((s) =>
            /access-control|origin:|content-type|status:|content-length/i.test(
              s,
            ),
          )
          .join("\n"),
        trace,
      ].join("\n");
    },
  );
}
