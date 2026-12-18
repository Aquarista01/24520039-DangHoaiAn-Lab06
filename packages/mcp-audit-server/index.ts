import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod/v4";
import { scan } from "./scan";

function createServer() {
  const server = new McpServer({ name: "mcp-audit-server", version: "2.0.0" });
  const inputSchema = z.strictObject({ dir: z.string().min(1).max(260) });
  const outputSchema = z.object({
    scanned: z.number(),
    findings: z.array(
      z.object({ file: z.string(), line: z.number(), rule: z.string() }),
    ),
    error: z.string().optional(),
  });
  for (const name of ["check_env_leaks", "audit_wcag_buttons"]) {
    server.registerTool(
      name,
      {
        description:
          name === "check_env_leaks"
            ? "Find exposed keys, unprotected env files and retired hosts."
            : "Check JSX for non-semantic controls, names and ARIA.",
        inputSchema,
        outputSchema,
        annotations: { readOnlyHint: true },
      },
      async ({ dir }) => {
        try {
          const result = outputSchema.parse(
            await scan(dir, name === "check_env_leaks"),
          );
          return {
            structuredContent: result,
            content: [{ type: "text" as const, text: JSON.stringify(result) }],
            isError: result.findings.length > 0,
          };
        } catch {
          const error = "Cannot scan this path within the project.";
          return {
            structuredContent: { scanned: 0, findings: [], error },
            isError: true,
            content: [{ type: "text" as const, text: error }],
          };
        }
      },
    );
  }
  return server;
}
await serveStdio(createServer);
