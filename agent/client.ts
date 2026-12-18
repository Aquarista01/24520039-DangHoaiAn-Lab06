import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
export async function connect(args?: string[]) {
  const client = new Client({ name: "lab-qa", version: "1.0.0" });
  if (!args) client.setVersionNegotiation({ mode: { pin: "2026-07-28" } });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: args ?? ["--import", "tsx", "packages/mcp-audit-server/index.ts"],
  });
  await client.connect(transport);
  return client;
}
