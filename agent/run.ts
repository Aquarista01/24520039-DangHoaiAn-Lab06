import { randomUUID } from "node:crypto";
import { openai, createOpenAI } from "@ai-sdk/openai";
import { connect } from "./client";
import { qaAgent } from "./qaAgent";
import { review } from "./approval";

const client = await connect();
try {
  if (process.argv.includes("--local")) {
    const provider = createOpenAI({
      baseURL: "http://127.0.0.1:18085/v1",
      apiKey: randomUUID(),
    });
    const agent = qaAgent(provider.chat("replay-local"), client, true);
    const result = await agent.generate({
      prompt:
        'Use audit_wcag_buttons with dir exactly "tests/fixtures/broken.tsx". Summarize the findings with a suggested accessible JSX correction. No file edits. /no_think',
      abortSignal: AbortSignal.timeout(150000),
    });
    const report = result.steps[0].toolResults[0];
    const target =
      /<button\s+(?:type="button"\s+)?onClick=\{save\}>\s*Save\s*<\/button>/;
    console.error(JSON.stringify(result.text));
    const candidate = target.exec(result.text)?.[0];
    if (!report || report.toolName !== "audit_wcag_buttons" || !candidate)
      throw Error("Local model did not complete the fixture review");
    console.log(
      JSON.stringify(
        {
          steps: result.steps.length,
          tool: report.toolName,
          report: report.output,
          scope: "use-native-button only, manual review required",
          suggestion: candidate,
        },
        null,
        2,
      ),
    );
  } else if (!process.env.OPENAI_API_KEY || !process.env.QA_MODEL) {
    console.log("Offline audit. No model invoked.");
    for (const name of ["check_env_leaks", "audit_wcag_buttons"]) {
      const report = await client.callTool({
        name,
        arguments: { dir: "apps" },
      });
      console.log(name, report.structuredContent);
      if (report.isError) process.exitCode = 1;
    }
  } else {
    const agent = qaAgent(openai(process.env.QA_MODEL), client);
    const result = await agent.generate({
      prompt: "Audit this lab, cite findings and suggest a patch if needed.",
    });
    console.log(JSON.stringify(result.text));
    for (const part of result.content) {
      if (
        part.type === "tool-approval-request" &&
        part.toolCall.toolName === "applyPatch"
      ) {
        console.log(await review(part.toolCall.input));
      }
    }
  }
} finally {
  await client.close();
}
