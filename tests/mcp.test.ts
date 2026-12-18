import { expect, it } from "vitest";
import { connect } from "../agent/client";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
it("negotiates MCP stdio and reports redacted, structured, recoverable defects", async () => {
  const client = await connect();
  const temp = await mkdtemp("tests/fixtures/probe-");
  try {
    expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(2);
    expect(tools.every((t) => t.inputSchema && t.outputSchema)).toBe(true);
    const call = (name: string, dir: string) =>
      client.callTool({ name, arguments: { dir } });
    const bad = await call("audit_wcag_buttons", "tests/fixtures/broken.tsx");
    expect(bad.isError).toBe(true);
    for (const rule of [
      "missing-accessible-name",
      "use-native-button",
      "invalid-pressed",
    ])
      expect(JSON.stringify(bad.structuredContent)).toContain(rule);
    const leak = await call("check_env_leaks", "tests/fixtures/synthetic.txt");
    expect(leak.isError).toBe(true);
    expect(JSON.stringify(leak)).not.toContain("FAKE_TEST_ONLY_INVALID");
    await writeFile(temp + "/.gitignore", "!.env\n");
    await writeFile(temp + "/.env", "");
    await writeFile(
      temp + "/host.txt",
      ["offline", "herokuapp", "com"].join("."),
    );
    await writeFile(
      temp + "/config.example",
      ["AWS_SECRET_ACCESS_KEY", "SYNTHETIC_ONLY"].join("="),
    );
    const env = await call("check_env_leaks", temp);
    expect(JSON.stringify(env.structuredContent)).toContain("unprotected-env");
    expect(JSON.stringify(env.structuredContent)).toContain("retired-host");
    expect(JSON.stringify(env.structuredContent)).toContain("possible-secret");
    expect(JSON.stringify(env)).not.toContain("SYNTHETIC_ONLY");
    for (const dir of ["../", "missing-path", ".git", ".GIT", ".LOCAL"])
      expect((await call("check_env_leaks", dir)).isError).toBe(true);
    for (const tool of tools) {
      const clean = await call(tool.name, "apps");
      expect(clean.structuredContent).toMatchObject({ findings: [] });
      expect(clean.isError).toBeFalsy();
    }
  } finally {
    await client.close();
    await rm(temp, { recursive: true, force: true });
  }
}, 30000);
