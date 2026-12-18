import { it, expect, vi, afterEach } from "vitest";
import { send } from "../apps/web/src/uploadClient";
afterEach(() => {
  vi.unstubAllGlobals();
});
it.each([401, 500])(
  "rejects HTTP %i even for a JSON response",
  async (status) => {
    vi.stubGlobal("fetch", async () => Response.json({}, { status }));
    await expect(
      send("posts", {}, "", new AbortController().signal),
    ).rejects.toThrow();
  },
);
it.each(["TimeoutError", "AbortError", "NetworkError"])(
  "propagates %s",
  async (name) => {
    vi.stubGlobal("fetch", async (_url: string, { signal }: RequestInit) => {
      expect(signal).toBeInstanceOf(AbortSignal);
      throw new DOMException("", name);
    });
    await expect(
      send("posts", {}, "", new AbortController().signal),
    ).rejects.toMatchObject({ name });
  },
);
