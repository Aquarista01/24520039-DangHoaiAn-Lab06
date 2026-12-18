import { openai } from "@ai-sdk/openai";
import { connect } from "./client";
import { qaAgent } from "./qaAgent";
import { review } from "./approval";

const client = await connect();
try {
  if (!process.env.OPENAI_API_KEY || !process.env.QA_MODEL) {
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
