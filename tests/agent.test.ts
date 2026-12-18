import { it, expect, vi } from "vitest";
import { MockLanguageModelV3 } from "ai/test";
import { qaAgent } from "../agent/qaAgent";
import { review } from "../agent/approval";
import { connect } from "../agent/client";
import { readFile } from "node:fs/promises";

import { fixtureSuggestion } from "../agent/fixture";

it("accepts only a grounded native button suggestion for the local probe", () => {
  const audit = {
    findings: [
      { file: "tests/fixtures/broken.tsx", rule: "use-native-button" },
    ],
  };
  const valid = "<button onClick={save}>Save</button>";
  expect(fixtureSuggestion(audit, valid)).toBe(valid);
  expect(fixtureSuggestion({ findings: [] }, valid)).toBeUndefined();
  for (const text of [
    '<div role="button">Save</div>',
    "<Save/>",
    valid + "<script/>",
  ]) {
    expect(fixtureSuggestion(audit, text)).toBeUndefined();
  }
});

const patch = { file: "App.tsx", before: "Evidence feed", after: "Changed" };
function repeated(toolName: string, input: unknown) {
  return new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [
        {
          type: "tool-call",
          toolName,
          toolCallId: crypto.randomUUID(),
          input: JSON.stringify(input),
        },
      ],
      finishReason: { unified: "tool-calls", raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    }),
  });
}
it("stops a repeating model after 15 steps and suspends writes for approval", async () => {
  const client = await connect();
  try {
    const model = repeated("audit_wcag_buttons", {
      dir: "tests/fixtures/broken.tsx",
    });
    const result = await qaAgent(model, client).generate({ prompt: "repeat" });
    expect(result.steps).toHaveLength(15);
    const before = await readFile("apps/web/src/App.tsx", "utf8");
    const approval = await qaAgent(
      repeated("applyPatch", patch),
      client,
    ).generate({ prompt: "edit" });
    expect(
      approval.content.some((p) => p.type === "tool-approval-request"),
    ).toBe(true);
    const deny = vi.fn(async () => false);
    expect(await review(patch, deny)).toBe("Declined");
    expect(deny).toHaveBeenCalledOnce();
    await expect(
      review({ ...patch, file: "../App.tsx" }, deny),
    ).rejects.toThrow();
    expect(await readFile("apps/web/src/App.tsx", "utf8")).toBe(before);
  } finally {
    await client.close();
  }
}, 30000);
