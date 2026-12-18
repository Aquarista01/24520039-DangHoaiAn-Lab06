import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
export async function connect(
  args: string[] = ["--import", "tsx", "packages/mcp-audit-server/index.ts"],
) {
  const client = new Client({ name: "lab-qa", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args,
  });
  await client.connect(transport);
  return client;
}
