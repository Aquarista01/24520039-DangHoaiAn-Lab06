import { z } from "zod/v4";
import {
  mediaSchema,
  PostSchema,
  postInput,
} from "../../../packages/contracts";

export async function send(
  path: string,
  data: unknown,
  token: string,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetch("/api/v2/" + path, {
    method: "POST",
    body: JSON.stringify(data),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Please sign in again."
        : "Request failed (HTTP " + response.status + ").",
    );
  return response.json();
}
function put(
  url: string,
  file: File,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.timeout = 60000;
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.setRequestHeader("If-None-Match", "*");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.floor((100 * e.loaded) / e.total));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(Error("Storage rejected this image."));
    xhr.onerror = () =>
      reject(Error("Could not reach storage. Check your connection."));
    xhr.onabort = () => reject(Error("Upload cancelled."));
    xhr.ontimeout = () => reject(Error("Storage timed out. Please retry."));
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal.removeEventListener("abort", abort);
    xhr.send(file);
  });
}
export async function upload(
  file: File,
  caption: string,
  token: string,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const meta = mediaSchema.parse({
    mimeType: file.type,
    size: file.size,
    fileName: file.name,
  });
  const urls = z
    .object({
      uploadUrl: z.url({ protocol: /^https?$/ }),
      publicUrl: z.url({ protocol: /^https?$/ }),
    })
    .parse(await send("media/sign", meta, token, signal));
  const data = postInput.parse({ caption, mediaUrl: urls.publicUrl });
  await put(urls.uploadUrl, file, signal, progress);
  return PostSchema.parse(await send("posts", data, token, signal));
}
