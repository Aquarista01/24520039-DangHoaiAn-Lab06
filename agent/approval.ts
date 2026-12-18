import { z } from "zod/v4";
import { resolve } from "node:path";
import { open, realpath } from "node:fs/promises";
import { createInterface } from "node:readline/promises";

export const patchSchema = z.strictObject({
  file: z.string().regex(/^[A-Z][a-zA-Z0-9]*\.tsx$/),
  before: z.string().min(1).max(1200),
  after: z.string().max(1200),
});
async function ask(description: string) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (
      (await terminal.question(
        description + "\nType APPROVE to edit this file: ",
      )) === "APPROVE"
    );
  } finally {
    terminal.close();
  }
}
export async function review(raw: unknown, confirm = ask) {
  const patch = patchSchema.parse(raw);
  const path = resolve(import.meta.dirname, "../apps/web/src", patch.file);
  if ((await realpath(path)) !== path) throw Error("Unexpected target");
  const description = JSON.stringify(patch, null, 2);
  if (!(await confirm(description))) return "Declined";
  const handle = await open(path, "r+");
  try {
    if ((await handle.stat()).nlink !== 1) throw Error("Linked target");
    const original = await handle.readFile("utf8");
    if (original.split(patch.before).length !== 2)
      throw Error("Stale or ambiguous edit");
    const bytes = Buffer.from(
      original.replace(patch.before, () => patch.after),
    );
    await handle.write(bytes, 0, bytes.length, 0);
    await handle.truncate(bytes.length);
    return "Applied";
  } finally {
    await handle.close();
  }
}
