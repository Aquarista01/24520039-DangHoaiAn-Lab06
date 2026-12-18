import { it, expect, vi, afterEach } from "vitest";
import { send, upload } from "../apps/web/src/uploadClient";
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

it.each([
  ["error", "Could not reach storage"],
  ["timeout", "Storage timed out"],
  ["abort", "Upload cancelled"],
  ["load", "Storage rejected"],
])("never publishes after a PUT %s failure", async (event, reason) => {
  const controller = new AbortController();
  const progress = vi.fn();
  const sign = vi.fn(async () =>
    Response.json({
      uploadUrl: "https://storage.example.org/upload",
      publicUrl: "https://cdn.example.org/image",
    }),
  );
  vi.stubGlobal("fetch", sign);
  class FailedRequest {
    status = 403;
    open = vi.fn();
    setRequestHeader = vi.fn();
    upload = {
      onprogress: vi.fn() as (progress: {
        lengthComputable: boolean;
        loaded: number;
        total: number;
      }) => void,
    };
    onabort = vi.fn() as () => void;
    onerror = vi.fn() as () => void;
    ontimeout = vi.fn() as () => void;
    onload = vi.fn() as () => void;
    onloadend = vi.fn() as () => void;
    abort() {
      this.onabort();
    }
    send() {
      this.upload.onprogress({ lengthComputable: true, loaded: 1, total: 2 });
      if (event === "abort") controller.abort();
      else if (event === "error") this.onerror();
      else if (event === "timeout") this.ontimeout();
      else this.onload();
      this.onloadend();
    }
  }
  vi.stubGlobal("XMLHttpRequest", FailedRequest);
  const file = new File(["test"], "test.png", { type: "image/png" });
  await expect(
    upload(file, "Practice frame", "", controller.signal, progress),
  ).rejects.toThrow(reason);
  expect(progress).toHaveBeenCalledWith(50);
  expect(sign).toHaveBeenCalledOnce();
});
