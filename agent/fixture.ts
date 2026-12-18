import { z } from "zod/v4";

// This is a narrow read-only smoke test, never an edit authorization.
export function fixtureSuggestion(output: unknown, text: string) {
  const audit = z
    .object({
      findings: z.array(z.object({ file: z.string(), rule: z.string() })),
    })
    .safeParse(output);
  if (
    !audit.success ||
    !audit.data.findings.some(
      (f) =>
        f.file === "tests/fixtures/broken.tsx" &&
        f.rule === "use-native-button",
    )
  )
    return;
  const code = text.trim().replace(/^\x60{3}(?:jsx|tsx)?\s*|\s*\x60{3}$/g, "");
  if (
    /^<button\s+(?:type="button"\s+)?onClick=\{save\}>\s*Save\s*<\/button>$/.test(
      code,
    )
  )
    return code;
}
